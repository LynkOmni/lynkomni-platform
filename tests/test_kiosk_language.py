"""Owner report 2026-11-27 ("LynkKiosk has its languages mixed up"): once the kiosk knows who is at the door, the whole screen
speaks that person's language, title and buttons included, never half the kiosk's language and half theirs; before that,
and for tickets and answers, everything is in the kiosk's own language.

Owner 2026-11-28: a small line then says which language is on, in the person's language, with one button back labelled in the kiosk's
own language (its only words in another language); pressing it shows the kiosk's language for that visit only."""
import os, unittest
try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KIOSK = "file://" + os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-lynk-kiosk.html")


@unittest.skipIf(sync_playwright is None, "playwright is not installed")
class KioskLanguage(unittest.TestCase):
    def door(self, b, kiosk_lang, pin, back=False):
        pg = b.new_page(viewport={"width": 1400, "height": 1000})
        pg.goto(KIOSK); pg.wait_for_selector("html[data-ready]")
        pg.locator('select[data-ctl="lang"]').select_option(kiosk_lang, force=True); pg.wait_for_timeout(200)
        pg.click('#screen [data-act="go:door"]')
        for d in pin:
            pg.click(f'#screen [data-act="at:digit:{d}"]')
        pg.wait_for_timeout(200)
        line = pg.locator("#screen .ph-langline")
        info = {"line": line.count(), "button_lang": line.locator("button").get_attribute("lang") if line.count() else None}
        if back and line.count():
            line.locator("button").click(); pg.wait_for_timeout(200)
        # the language line is the only place with the kiosk's own words: the rest of the screen is compared without it
        text = pg.evaluate("(() => { const s = document.querySelector('#screen').cloneNode(true); s.querySelectorAll('.ph-langline').forEach((e) => e.remove()); document.body.appendChild(s); const x = s.innerText; s.remove(); return x; })()")
        langs = set(pg.evaluate("[...document.querySelectorAll('#screen [lang]')].filter(e => !e.closest('.ph-langline button')).map(e => e.lang)"))
        pg.close()
        return text, langs, info

    def test_the_person_sees_one_language(self):
        with sync_playwright() as p:
            b = p.chromium.launch()
            for pin, own in (("482913", "fr"), ("739154", "en")):                # sample Aline speaks French, sample Eric English
                for kiosk in ("en", "fr", "sw"):
                    with self.subTest(person=own, kiosk=kiosk):
                        text, langs, info = self.door(b, kiosk, pin)
                        same, _, mine = self.door(b, own, pin)
                        self.assertEqual(text, same, "the screen is wholly in the person's own language")
                        self.assertEqual(langs, {own}, "every part of the screen says the person's language")
                        self.assertEqual(mine["line"], 0, "no line when the kiosk already speaks the person's language")
                        if kiosk != own:
                            self.assertEqual((info["line"], info["button_lang"]), (1, kiosk), "a line says which language is on, with one button back in the kiosk's language")
                            back, back_langs, _ = self.door(b, kiosk, pin, back=True)
                            self.assertNotEqual(back, text, "the button brings the kiosk's own language back")
                            self.assertFalse(back_langs - {kiosk}, "after going back, nothing is left in the person's language")
