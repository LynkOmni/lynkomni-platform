"""One English word can mean two things ("Leave" a hub, "Leave" as holidays). A translation copied from
one meaning to the other is wrong, so these pairs must never be the same text in any language."""
import json
import unittest
from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "web"
# (text, its other meaning, languages where one word truly serves both)
PAIRS = [
    ("support-own:ohv_helper", "support-own:olv_p_assistant", ()),         # a person who helps / the automatic assistant
    ("office:of_stage_lost", "office:wh_r_lost", ("bs", "de", "hr", "nb", "pt", "qu", "ro", "sr-Latn", "sr", "sv", "yi", "zu")),   # a deal lost / a thing mislaid
    ("office:ct_st_terminated", "office:ct_st_expired", ()),   # ended by someone / its time ran out
    ("office:acl_col_credit", "office:cm_col_credit", ("fr", "pt", "fil", "id", "ms")),   # the accounting column / whose sale it was
    ("office:hb_leave", "work:wk_page_hr_leave", ()),                     # leave a hub / holidays
    ("shell:hi_leave", "work:wk_page_hr_leave", ()),                     # leave without saving / holidays
    ("office:fb_focus_driver", "office:gd_driver", ()),                  # moves a result / drives a car
    ("office:fb_pstate_active", "tracking:trk_under_way", ()),           # a plan in progress / on the road
    ("office:sc_scr_clear", "market:mk_clear", ()),                      # nothing found / erase
    ("office:fa_col_charge", "pos:charge", ()),                          # loss of value / take a payment
    ("office:acl_mv_charge", "pos:charge", ()),
    ("office:wh_u_box", "office:vr_f_box", ("ha", "zu", "yo", "id", "ms", "sw", "fil", "sm", "tr", "bn", "yi", "qu")),  # carton / box on a form
    ("office:fc_ms_active", "office:dp_env_live", ()),                   # in use / not a test
    ("shell:change", "pos:change", ()),                                  # change it / cash change
    ("shell:ppl_at_vstate_left", "pos:key_left", ()),                    # has gone / the left arrow
    ("work:wk_col_left", "pos:key_left", ()),                            # what remains / the left arrow
    ("office:ex_f_rate", "work:wf_rate", ()),                            # exchange rate / give a rating
    ("shared:sv_ch_post", "permissions:pm_right_post", ()),              # by mail / post to the books
    ("shell:ppl_sec_clt", "plans:pf_collections", ()),                   # picking up / getting paid what is owed
    ("office:mk_record_made", "office:pt_report_post", ()),              # record production / report a post
    ("office:gl_f_owner", "office:of_role_owner", ()),                   # in charge of a task / owns the business
    ("office:gw_col_owner", "office:of_role_owner", ()),
    ("work:wk_page_hr_pay", "wallet:wl_pay", ()),      # wages / to pay
    ("emulators/health-ward:wd_leave", "work:wf_ch_end", ("nl",)),      # wages / to pay
    ("work:wk_col_left", "shell:ppl_at_vstate_left", ()),      # what remains / has gone
    ("gate:ga_p_move", "pos:change", ()),      # change it / coins back
    ("shell:ppl_qu_r_left", "office:bo_left_n", ()),      # left the line / still free
    ("emulators/merchant-phone:drv_title", "office:gd_driver", ("hi", "sd", "ur")),  # a device's software / a person who drives
    ("office:of_acct_4000", "office:cs_role_sales", ("am", "ar", "be", "bg", "bs", "ckb", "el", "es", "fa", "fil", "fr", "ha", "he", "hi", "hr", "id", "it", "ms", "nb", "pl", "ps", "pt", "ro", "ru", "sd", "sr", "sr-Latn", "sv", "sw", "ta", "ug", "uk", "ur", "yo")),  # what was sold / the people who sell
    ("office:of_col_rate", "office:acl_col_rate", ()),      # money of another country / a percentage
]


def text(ref, lang):
    pack, key = ref.split(":")
    folder = WEB / pack if (WEB / pack / "i18n").is_dir() else WEB / "emulators" / pack
    return json.loads((folder / "i18n" / f"{lang}.json").read_text(encoding="utf-8"))["texts"][key].strip().lower()


class Thousands(unittest.TestCase):
    """In French, German, Spanish and many more, 1,000 is read as one. A number of thousands inside a text is written 1000 in every
    language; amounts and counts the page works out are written by the page in the reader's own way. Examples to type (hint) and the
    sample question of LynkQuery are left alone."""
    def test_no_text_holds_a_number_with_the_english_comma(self):
        import re
        bad = [f"{p.relative_to(WEB)}: {k}" for p in WEB.rglob("strings.en.json") if "dist" not in p.parts
               for k, v in json.loads(p.read_text(encoding="utf-8")).items()
               if isinstance(v, str) and "_hint_" not in k and "query" not in p.parts and re.search(r"(?<![\d.])\d{1,3},\d{3}(?!\d)", v)]
        self.assertEqual(bad, [])


class WordMeanings(unittest.TestCase):
    maxDiff = None
    def test_two_meanings_never_share_one_translation(self):
        langs = sorted(p.stem for p in (WEB / "office" / "i18n").glob("*.json") if p.stem != "en")
        wrong = [f"{lang}: {a} is the same as {b} ({text(a, lang)})" for a, b, both in PAIRS for lang in langs
                 if lang not in both and text(a, lang) == text(b, lang)]
        self.assertEqual(wrong, [])


if __name__ == "__main__":
    unittest.main()
