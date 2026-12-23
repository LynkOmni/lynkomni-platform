"""The one email template and its sending (CONNECT UPDATE, blueprint 71.7)."""
import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from core import emails as E
from services import emails as S
from services import messages as M
from services.translation import languages

READY = [k for k in E.KINDS if E.has_words(k)]
FACTS = ["Android, 21:14"]


def parts(m):
    text = m.get_body(("plain",)).get_content()
    page = next(p for p in m.walk() if p.get_content_type() == "text/html").get_content()
    return text, page


class Template(unittest.TestCase):
    def test_the_register_agrees_with_every_other_register(self):
        self.assertEqual(E.problems(), [])

    def test_every_account_and_security_email_in_every_language(self):
        self.assertGreaterEqual(len(READY), 28)
        for lang in languages():
            for kind in READY:
                m = E.compose(kind, lang, 2026, to="a@example.com", word="Mango", lines=FACTS)
                text, page = parts(m)
                rtl = E.direction(lang) == "rtl"
                self.assertIn(f'<html lang="{lang}" dir="{"rtl" if rtl else "ltr"}">', page)
                for t in (text, page):
                    self.assertIn("Mango", t, (lang, kind))
                    self.assertIn("LynkOmni is a product of CruxOmni Group.", t)
                self.assertIn(E.words(lang)["msg_never_ask"], text)
                self.assertIn(E.words(lang)[f"ntf_basis_{E.KINDS[kind]['basis']}"], text)
                self.assertNotIn("Mango", m["Subject"])
                self.assertNotRegex(text, r"\{\w+\}|\bem_|\bntf_")
                self.assertLessEqual(len(page.encode()), E.REG["template"]["max_html_kb"] * 1024)

    def test_no_tracking_no_web_loads_no_script(self):
        for kind in READY:
            page = parts(E.compose(kind, "en", 2026, word="Mango"))[1]
            self.assertEqual(set(re.findall(r'src="([^"]*)"', page)), {"cid:logo-light", "cid:logo-dark", "cid:mark-light", "cid:mark-dark"})
            self.assertNotRegex(page, r"<script|<form|<input|url\(|@import|<link")
            for a in re.findall(r'href="([^"]*)"', page):
                self.assertTrue(E.inside(a), a)
            self.assertLessEqual(page.count("<a "), 1)

    def test_pictures_travel_in_the_email_with_a_name(self):
        m = E.compose("new_sign_in", "en", 2026)
        got = {p["Content-ID"] for p in m.walk() if p.get_content_type() == "image/png"}
        self.assertEqual(got, {"<logo-light>", "<logo-dark>", "<mark-light>", "<mark-dark>"})
        self.assertNotRegex(parts(m)[1], r'<img(?![^>]*alt="[^"]+")')

    def test_typed_text_is_never_page_code(self):
        page = parts(E.compose("new_sign_in", "en", 2026, word='"><b>x', lines=["<img src=x>"]))[1]
        self.assertNotIn("<img src=x>", page)
        self.assertNotIn("<b>x", page)

    def test_a_header_never_takes_a_second_line(self):
        with self.assertRaises(ValueError):
            E.compose("new_sign_in", "en", 2026, to="a@example.com\nBcc: b@example.com")

    def test_buttons_open_only_lynkomni(self):
        self.assertTrue(E.inside("https://account.lynkomni.com/security"))
        for bad in ("http://account.lynkomni.com/", "https://account.lynkomni.com.evil.example/", "https://lynkomni.com@evil.example/", "javascript:alert(1)", "", None):
            self.assertFalse(E.inside(bad), bad)
        with self.assertRaises(ValueError):
            E.compose("account_created", "en", 2026, path=".evil.example/")

    def test_a_kind_without_words_is_never_an_email(self):
        waiting = [k for v in E.due().values() for k in v]
        self.assertFalse(set(waiting) & set(READY))
        self.assertEqual(len(waiting) + len([k for k in READY if "email" in E.KINDS[k]["channels"]]), sum("email" in k["channels"] for k in E.KINDS.values()))
        for k in waiting:
            with self.assertRaises(E.NoWords):
                E.compose(k, "en", 2026)

    def test_optional_emails_need_a_one_tap_stop_and_a_postal_address(self):
        news = next(k for k in E.KINDS.values() if "email" in k["channels"] and E.stream_of(k["sender"])["optional"])
        words, address = E.words("en"), E.REG["postal_address"]
        words[f"em_{news['id']}"] = "News"
        stop = "https://news.lynkomni.com/stop"
        try:
            with self.assertRaises(ValueError):
                E.compose(news["id"], "en", 2026)
            with self.assertRaises(ValueError):
                E.compose(news["id"], "en", 2026, stop_url=stop)
            E.REG["postal_address"] = "Sample street 1"
            m = E.compose(news["id"], "en", 2026, stop_url=stop)
            self.assertEqual((m["List-Unsubscribe"], m["List-Unsubscribe-Post"]), (f"<{stop}>", "List-Unsubscribe=One-Click"))
            self.assertIn("Sample street 1", parts(m)[0])
        finally:
            E.REG["postal_address"] = address
            del words[f"em_{news['id']}"]
        self.assertIsNone(E.compose("new_sign_in", "en", 2026)["List-Unsubscribe"])


class Sending(unittest.TestCase):
    def desk(self, **k):
        self.door = S.SandboxEmailDoor(**k)
        self.told = []
        return S.EmailDesk(self.door, lambda p: {"to": "a@example.com", "word": "Mango"} if p == "p1" else {}, on_tell=lambda *a: self.told.append(a))

    def test_nothing_leaves_a_domain_without_its_proof(self):
        good = {"spf": True, "dkim_bits": 2048, "dmarc": "reject"}
        for change, name in (({"spf": False}, "spf"), ({"dkim_bits": 1024}, "dkim"), ({"dmarc": "none"}, "dmarc")):
            self.assertEqual(E.proof("mail.lynkomni.com", {**good, **change}), [name])
            d = self.desk(found={"mail.lynkomni.com": {**good, **change}})
            self.assertEqual((d.send("p1", "new_sign_in", "en"), self.door.sent), ("no_proof", []))
        self.assertEqual(E.proof("mail.lynkomni.com", good), [])
        self.assertEqual(E.proof("evil.example", good), ["domain"])

    def test_the_message_engine_sends_through_it(self):
        d = self.desk()
        n = M.Notifier(d)
        self.assertTrue(n.sender.deliver("email", "p1", "new_sign_in", "fr"))
        self.assertEqual(self.door.sent[0][0], "security")
        self.assertEqual(self.door.sent[0][1]["Content-Language"], "fr")
        self.assertFalse(d.deliver("email", "nobody", "new_sign_in", "fr"))
        self.assertFalse(d.deliver("email", "p1", E.due()["7"][0], "fr"))
        self.assertFalse(d.deliver("push", "p1", "new_sign_in", "fr"))
        self.assertNotIn("nobody", str(d.held))

    def test_only_news_ever_pauses(self):
        # 1000 sent: the limits are 1 complaint and 20 bounces; one more is over.
        self.assertEqual([E.watch("news", 1000, b, c) for b, c in ((20, 1), (21, 0), (0, 2))], ["ok", "pause", "pause"])
        self.assertEqual(E.watch("news", 999, 900, 900), "ok")
        self.assertEqual(E.watch("security", 1000, 21, 0), "tell")
        d = self.desk()
        d.totals["security"]["sent"] = d.totals["news"]["sent"] = 1000
        d.report("security", bounced=30)
        d.report("security", bounced=1)
        d.report("news", complained=2)
        self.assertEqual((self.told, list(d.paused)), ([("security", "tell"), ("news", "pause")], ["news"]))
        self.assertEqual(d.send("p1", "new_sign_in", "en"), "sent")
        self.assertFalse(d.start_again("news", "staff1", " "))
        self.assertTrue(d.start_again("news", "staff1", "The list was cleaned"))


if __name__ == "__main__":
    unittest.main()
