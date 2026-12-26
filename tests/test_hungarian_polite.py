"""Hungarian speaks to people politely (Ön), in every word list, never mixed with the familiar form (te).

The voice rule is in catalog/translation-quality.v1.json. Found 2026-12-25: about 1,300 of LynkOmni's Hungarian texts said "te" and the rest "Ön"."""
import glob
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# words that are only ever the familiar form; a new familiar word found on a screen joins the list
FAMILIAR = set("""
adataid adataidat adhatsz adj adod adsz ajánlanál ajánlasz ajánlatod ajánlatodat akarod alakíts alkalmazáskulcsaidat alkalmazásod alkalmazásodból
aláírásod arcoddal automatizálásaidat azonosságod bankod bankodat barátodnak begépelnéd beilleszthess bejelentkezel bejelentkeztél
bejelentkezésed bekapcsolod beleegyeztél beleegyezéseddel beszállítóidnak beszélgetésedet beszélj betűtípusaidat beállításaidat beírod
beírsz beírtad beírtál biztosítóddal boltod boltodban borítóképed béredet bérjegyzékeidet böngésződ csapatodat csapatodból csapatoddal
csapatodnak csatlakozol csatlakoztasd csatlakoztass csatlakoztál csatlakozz csevegj csevegtél csevegésed csomagod csomagodban csoportod
csoportodat csoportodból címed címedet dokumentumaid dolgaidat dolgozz dátumod dátumodat döntesz dönts döntéseid döntöd egységed eladtál
eladásaidat eladásod eladásodat elfogadod elhagyod elküldheted elküldted ellenőrizd ellenőrizheted ellenőrizhetsz ellenőrizz ellenőrzésedre
eltávolíthatod eltávolítod eltávolíts elutasítottad elvesztetted elveszíted elérhetőséged elérhetőségedre elérj elérjétek elérted emlékeztesd
emlékeztess energiád engedd engedj engedélyeztél erősíted erősítesz erősítsd eszközeid eszközeiden eszközeidet eszközöd eszközödet eszközödre
eszközödön exportálhatod fejezd fejezed felhasználóneved felhasználóneveddel felhasználónevedet feloldd felőled fizesd fizess fizeted fizethetsz
fizetsz fiókod fiókodat fiókodba fiókodban fiókoddal fiókodhoz fiókodra fogadj fogsz folytasd folytathatod fontold fordulj fordulsz fordítod
fordítsd futtasd futtass fájljaid fájljaidat gombjaid gondolod gondoltál győződj gyűjts gépeden hagyd hagyhatod hagyod hardvered hasonlíthatsz
hasonlítsd használd használj használod használsz használtál helyed helyezd helyezheted helyzeted hibád hirdess hozd hozz hozzáadhatsz hozzáadj
hozzáadsz hozzáadtad hozzád hozzáférésed hozzájárulásod hozzájárulásoddal hívd időd igazold igazoltad igazolványod igazolványodat igazolványoddal
igazolványodon illessz illeszd indoklásoddal indulhatsz indíts intézd irányíts ismered javíthatsz javíts javítsd jegyed jegyeid jegyezd
jegyeztess jelenléted jelenlétedet jelentkezel jelentkeztetheted jelentkeztél jelentkezz jelents jelentéseid jelkulcsod jelszavad jelszavadat
jelöld jutalmazd jutalékod jutalékodat juthatsz járműved járműveidet jársz jössz kapcsolataid kapcsolataidat kapcsolataidnak kapcsolatod kapcsold
kapcsolj kapj kapod kapsz kaptad keresd keress kereséseid keretedet kerülsz kerültél kezdd kezdeményezhetsz kezdesz kezdj kifizetheted
kifizetéseid kihagyhatod kijavíthasd kijavítod kijelentkeztél kijelentkezz kikapcsold kikapcsolhatod kikapcsolsz kilépsz kiléptél
kirakatajánlatod kirakatod koppints korlátaidon kosarad kártyaadataidat kártyaszámodat kártyád kártyádat kártyáid kártyáidra képezd kérd kérdezd
kérdezed kérdezz kérdésed kérdéseidet kéred kérheted kérj kértél kérésed kérésedre készítettél készíts készítsd készíttess kínáld kínálj
kódjaidat kódod kódodat kódoddal költesz költsd költségedet könyveid könyveidben könyvelésed könyvelőd könyvelőddel könyvelődnek kövesd kövess
követheted következel követőkódod közeledben közönséged küldd küldesz küldhetsz küldj küldjetek küldjétek küldtél legyél leiratkozhatsz leszel
letöltsd leválassz lezárhatod lezárod lezártad leállíthatod logód logódat logóddal logódnak lásd láss láthatod láthatsz látod látogatásod látsz
láttad láttál lépj lépéseid magad magadat magadnak magyarázd maradj marketinged megbíznod megbízol megerősíted megerősítetted megerősítésedre
meghívásodat megismételned megkapod megnyithasd megnyitod megnézd megoszd megosztanál megosztasz megosztod megszakítottad megszüntesd megtartasz
megtenned megváltoztatod menj menned mentsd mesélj mindened mindennapjaid mobilszolgáltatód mondasz mondatodból mondd mondj mondtad mondtátok
monogramod munkaterületed munkatársaid munkádat mutasd mutass márkáddal módod módosíthatod módosíthatsz módosítsd mögötted napod neked neved
neveddel nevedet nevedre nevezd nyelveden nyilvántartásaidat nyisd nyiss nyithasd nyithatsz nyitod nyomd nyomj nyomtass nyugtád nálad nélküled
nézd nézz oldalad oldalaidon oldd olvasd olvass országcsomagodból országod országodban országodra ossz oszd osztasz partnerazonosítód piszkozatod
pontod pontozod pontszámaid pontszámodnak prioritásod próbáld próbálj példányoddal pénzed pénzedet pénztárcád rajtad regisztrálj rekordjaid
rekordjaidat rendelj rendelésed rendeléseidről rezgésbeállításaid riasztásaid rád rászámolsz régiódból részed részedet rólad rögzítetted rögzítsd
rövidítsd sajátjaid sajátod sorod sorszámod sorszámodat storefrontod szabályod szavad szavadat szavazólapod szereped szerepköröd szeretnéd
szeretnél szervezeted szimuláld szolgáld szolgáltatásaidat szolgáltatód szolgáltatódat szolgáltatódhoz sztornózod szállítasz szállításodat
számaidból számládról számláidon számlázz számod számodat számoddal számold számítógéped színedben színeid színeidet szólj szólítsd szöveged
szövegedet szükséged születtél szüneteltetheted találj tartalékkódjaid tartottál tartozol tarts tartsd te tedd teendőd tegyél telefonod
telefonodat telefonodon telefonodra telefonodtól telefonszámod telefonszámodat teljesítsd tenned tennél terméked termékeidet tervezd tervezz
területeden területedet területedről teszteld tesztlistádat tesztlistádon tesztlistádra tettél továbblépsz továbbíts továbbítsd tudd tudhatsz
tudnál tájékoztatódra tárold tárolsz társulj távolítsd távozhatsz távozol téged töltesz tölts töltsd törlöd töröld törölheted törölhetsz tőled
ujjadat ujjaddal ujjlenyomatoddal utasítsd utasításod vedd vegyél veled vennél vesd veszel vevőid vezesd vezethetsz vezetőd vezetődet vezetődnek
vidd visszajutsz visszajössz visszakerülj visszautaid visszavonhatod vitádat voltál válassz válaszaid válaszaidat válaszd válaszod válaszodat
válaszolj válaszolsz válaszoltál választanád választasz választod választottad választottál választásaid választásaidat választásod választásodat
vállalkozásaid vállalkozásod vállalkozásodat vállalkozásodhoz vállalkozásodnak változásaid váltópénzed váltópénzedet várd várj várod városodban
vársz vártál vásárlóid vásárolj vásároljatok vásároltál védd védelmed végezd végezz végösszeged véleményed zárd zárj zárod zárold zárolj zártad
állhatsz állj állsz állítottad állíts állítsd általad árulj átadd átveheted életkorod életkorodat érints érintsd érj értesítésed értesülsz
értékelj értékesíts értél érzed írasd írd írj írjatok írod írsz óráidat összegedet összekapcsolj összevonj ügyeidet ügyfeleid ügyfeleiddel
ügyfeleidet ügyféladataidhoz ügyszámod üzeneted üzeneteid üzleted üzletedhez üzletednek őrizd
""".split())
WORD = re.compile(r"[a-záéíóöőúüű]+")


def familiar(text):
    plain = re.sub(r"\{[^}]*\}", " ", text).lower()
    return sorted({w for w in WORD.findall(plain) if w in FAMILIAR} | ({"te vagy"} if re.search(r"\bte vagy\b", plain) else set()))


class HungarianIsPolite(unittest.TestCase):
    def test_the_check_tells_the_two_apart(self):
        self.assertEqual(familiar("Írd be a PIN-kódod"), ["kódod", "írd"])
        self.assertEqual(familiar("Írja be a PIN-kódját. Kérjük, ellenőrizze."), [])

    def test_no_text_uses_the_familiar_form(self):
        packs = glob.glob(os.path.join(ROOT, "web", "**", "i18n", "hu.json"), recursive=True)
        self.assertGreater(len(packs), 50)
        wrong = []
        for path in sorted(packs):
            with open(path, encoding="utf-8") as f:
                texts = json.load(f)["texts"]
            wrong += [f"{os.path.relpath(path, ROOT)} {key}: {found} in {text[:90]!r}" for key, text in texts.items() if (found := familiar(text))]
        self.assertEqual(wrong, [], "\n".join(wrong[:40]))


if __name__ == "__main__":
    unittest.main()
