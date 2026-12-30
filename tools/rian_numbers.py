#!/usr/bin/env python3
"""The numbers two to twelve as words in every finished language, for core/rian.py: a figure a model reads from "four stones" stands in the
document although no digit does. Written by hand; forms by gender, case or class stand beside each other. Writes catalog/rian.v1.json number_words
(then python3 tools/rian_vectors.py). A word is only ever used to confirm a value the model names for that very passage, never to find one."""
import json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORDS = """
am|ሁለት|ሦስት,ሶስት|አራት|አምስት|ስድስት|ሰባት|ስምንት|ዘጠኝ|አስር,ዐሥር|አስራ አንድ|አስራ ሁለት
ar|اثنان,اثنين,اثنتان,اثنتين|ثلاثة,ثلاث|أربعة,أربع|خمسة,خمس|ستة,ست|سبعة,سبع|ثمانية,ثماني,ثمان|تسعة,تسع|عشرة,عشر|أحد عشر,إحدى عشرة|اثنا عشر,اثنتا عشرة,اثني عشر
be|два,дзве,двух|тры,трох|чатыры,чатырох|пяць,пяці|шэсць,шасці|сем,сямі|восем,васьмі|дзевяць,дзевяці|дзесяць,дзесяці|адзінаццаць|дванаццаць
bg|два,две,двама|три,трима|четири,четирима|пет|шест|седем|осем|девет|десет|единадесет,единайсет|дванадесет,дванайсет
bn|দুই,দুটি,দুজন|তিন,তিনটি|চার,চারটি|পাঁচ,পাঁচটি|ছয়,ছয়টি|সাত,সাতটি|আট,আটটি|নয়,নয়টি|দশ,দশটি|এগারো|বারো
bs|dva,dvije|tri|četiri|pet|šest|sedam|osam|devet|deset|jedanaest|dvanaest
ckb|دوو|سێ|چوار|پێنج|شەش|حەوت|هەشت|نۆ|دە|یازدە|دوازدە
de|zwei,zweier|drei,dreier|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf
el|δύο,δυο|τρεις,τρία,τριών|τέσσερις,τέσσερα,τεσσάρων|πέντε|έξι|επτά,εφτά|οκτώ,οχτώ|εννέα,εννιά|δέκα|έντεκα|δώδεκα
en|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve
es|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce
fa|دو|سه|چهار|پنج|شش|هفت|هشت|نه|ده|یازده|دوازده
fil|dalawa,dalawang|tatlo,tatlong|apat|lima,limang|anim|pito,pitong|walo,walong|siyam|sampu,sampung|labing-isa,labing-isang|labindalawa,labindalawang
fr|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze
ha|biyu|uku|huɗu|biyar|shida|bakwai|takwas|tara|goma|goma sha ɗaya|goma sha biyu
he|שניים,שתיים,שני,שתי|שלושה,שלוש|ארבעה,ארבע|חמישה,חמש|שישה,שש|שבעה,שבע|שמונה|תשעה,תשע|עשרה,עשר|אחד עשר,אחת עשרה|שנים עשר,שתים עשרה
hi|दो|तीन|चार|पाँच,पांच|छह,छः|सात|आठ|नौ|दस|ग्यारह|बारह
hr|dva,dvije|tri|četiri|pet|šest|sedam|osam|devet|deset|jedanaest|dvanaest
hu|kettő,két|három|négy|öt|hat|hét|nyolc|kilenc|tíz|tizenegy|tizenkettő,tizenkét
id|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|dua belas
it|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici
ja|二,二つ|三,三つ|四,四つ|五,五つ|六,六つ|七,七つ|八,八つ|九,九つ|十|十一|十二
ko|둘,두,이|셋,세,삼|넷,네,사|다섯,오|여섯,육|일곱,칠|여덟,팔|아홉,구|열,십|열하나,열한,십일|열둘,열두,십이
ms|dua|tiga|empat|lima|enam|tujuh|lapan|sembilan|sepuluh|sebelas|dua belas
nb|to|tre|fire|fem|seks|sju,syv|åtte|ni|ti|elleve|tolv
nl|twee|drie|vier|vijf|zes|zeven|acht|negen|tien|elf|twaalf
pl|dwa,dwie,dwóch|trzy,trzech|cztery,czterech|pięć,pięciu|sześć,sześciu|siedem,siedmiu|osiem,ośmiu|dziewięć,dziewięciu|dziesięć,dziesięciu|jedenaście|dwanaście
ps|دوه|درې|څلور|پنځه|شپږ|اووه|اته|نهه|لس|یوولس|دوولس
pt|dois,duas|três|quatro|cinco|seis|sete|oito|nove|dez|onze|doze
qu|iskay|kimsa|tawa|pichqa|suqta|qanchis|pusaq|isqun|chunka|chunka hukniyuq|chunka iskayniyuq
ro|doi,două|trei|patru|cinci|șase|șapte|opt|nouă|zece|unsprezece|doisprezece,douăsprezece
ru|два,две,двух|три,трёх,трех|четыре,четырёх,четырех|пять,пяти|шесть,шести|семь,семи|восемь,восьми|девять,девяти|десять,десяти|одиннадцать|двенадцать
rw|kabiri,abiri,ebyiri,bibiri,babiri,zibiri|gatatu,atatu,eshatu,bitatu,batatu|kane,ane,enye,bine,bane|gatanu,atanu,eshanu,bitanu,batanu|gatandatu,atandatu,esheshatu,bitandatu,batandatu|karindwi,arindwi,ndwi,birindwi,barindwi|umunani|icyenda|icumi|cumi na rimwe,cumi n'umwe|cumi na kabiri,cumi n'abiri,cumi n'ebyiri
sd|ٻه|ٽي|چار|پنج|ڇهه|ست|اٺ|نو|ڏهه|يارهن|ٻارهن
sm|lua|tolu|fa|lima|ono|fitu|valu|iva|sefulu|sefulu ma le tasi|sefulu ma le lua
sr|два,две|три|четири|пет|шест|седам|осам|девет|десет|једанаест|дванаест
sv|två|tre|fyra|fem|sex|sju|åtta|nio|tio|elva|tolv
sw|mbili,wawili,viwili,mawili|tatu,watatu,vitatu,matatu|nne,wanne,vinne,manne|tano,watano,vitano,matano|sita|saba|nane,wanane,vinane|tisa|kumi|kumi na moja|kumi na mbili
ta|இரண்டு,இரு|மூன்று|நான்கு,நாலு|ஐந்து|ஆறு|ஏழு|எட்டு|ஒன்பது|பத்து|பதினொன்று|பன்னிரண்டு
th|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ|สิบเอ็ด|สิบสอง
tr|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|on bir|on iki
ug|ئىككى|ئۈچ|تۆت|بەش|ئالتە|يەتتە|سەككىز|توققۇز|ئون|ئون بىر|ئون ئىككى
uk|два,дві,двох|три,трьох|чотири,чотирьох|п'ять,п’ять,п'яти,п’яти|шість,шести|сім,семи|вісім,восьми|дев'ять,дев’ять|десять,десяти|одинадцять|дванадцять
ur|دو|تین|چار|پانچ|چھ|سات|آٹھ|نو|دس|گیارہ|بارہ
vi|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|mười một|mười hai
yi|צוויי|דרײַ,דריי|פֿיר|פֿינף|זעקס|זיבן|אַכט|נײַן|צען|עלף|צוועלף
yo|méjì|mẹ́ta|mẹ́rin|márùn-ún,márùn|mẹ́fà|méje|mẹ́jọ|mẹ́sàn-án,mẹ́sàn|mẹ́wàá|mọ́kànlá|méjìlá
zh-Hans|二,两|三|四|五|六|七|八|九|十|十一|十二
zh-Hant|二,兩|三|四|五|六|七|八|九|十|十一|十二
zu|bili,ezimbili,ababili,amabili|thathu,ezintathu,abathathu,amathathu|ne,ezine,abane,amane|hlanu,ezinhlanu,abahlanu,amahlanu|isithupha,eziyisithupha|isikhombisa,eziyisikhombisa|isishiyagalombili|isishiyagalolunye|ishumi,eziyishumi|ishumi nanye|ishumi nambili
"""

# half, a third, a quarter: said as words, they are never seen among the figures, so they are named to the model and to the last check
PARTS = """
am|ግማሽ|ሲሶ,አንድ ሦስተኛ|ሩብ
ar|نصف,النصف|ثلث,الثلث|ربع,الربع,أرباع
be|палова,палову,паловы,палове|траціна,траціну,траціны|чвэрць,чвэрці
bg|половина,половината|една трета,две трети|четвърт,четвъртина,три четвърти
bn|অর্ধেক|এক-তৃতীয়াংশ,এক তৃতীয়াংশ|এক-চতুর্থাংশ,এক চতুর্থাংশ
bs|polovina,polovinu,polovine,pola|trećina,trećinu,trećine|četvrtina,četvrtinu,četvrtine
ckb|نیوە,نیوەی|سێیەک|چارەک,چواریەک
de|hälfte,halbe,halber,halben,halbes,halb|drittel|viertel,dreiviertel
el|μισό,μισή,μισά,μισού,μισής|ένα τρίτο,δύο τρίτα|τέταρτο,τέταρτα
en|half|one third,a third,two thirds|quarter,quarters
es|mitad|un tercio,dos tercios,tercera parte|cuarta parte,un cuarto,tres cuartos,tres cuartas
fa|نصف,نیم|یک سوم,ثلث|یک چهارم,ربع
fil|kalahati|ikatlong bahagi|ikaapat na bahagi,sangkapat
fr|moitié,demi-tarif,demi-prix|un tiers,deux tiers|un quart,trois quarts
ha|rabi,rabin|sulusi,kashi ɗaya cikin uku|rubu'i,kwata
he|חצי,מחצית|שליש|רבע
hi|आधा,आधी,आधे|एक तिहाई,तिहाई|चौथाई
hr|polovina,polovinu,polovice,polovicu,pola|trećina,trećinu,trećine|četvrtina,četvrtinu,četvrtine
hu|fele,felét,felébe,félár,féláron|harmada,harmadát|negyede,negyedét,háromnegyed
id|setengah,separuh,setengahnya|sepertiga|seperempat,tiga perempat
it|metà|un terzo,due terzi|un quarto,tre quarti
ja|半分,半額,半値|三分の一,3分の1|四分の一,4分の1,四分の三,4分の3
ko|절반,반값|삼분의 일,3분의 1|사분의 일,4분의 1,4분의 3
ms|separuh,setengah|sepertiga,satu pertiga|suku,tiga suku
nb|halvparten,halv,halve,halvt|en tredjedel,tredjedel|en fjerdedel,fjerdedel,trekvart
nl|helft,halve,half|een derde,twee derde|een kwart,kwart,driekwart
pl|połowa,połowę,połowy,połowie,pół|jedna trzecia,jedną trzecią,trzecią część|ćwierć,jedna czwarta,trzy czwarte
ps|نیمایي,نیم|دریمه برخه|څلورمه برخه
pt|metade|um terço,dois terços|um quarto,três quartos,quarta parte
qu|chawpi,chawpin|kimsa ñiqin|tawa ñiqin
ro|jumătate|o treime,treime,două treimi|un sfert,sfert,trei sferturi
ru|половина,половину,половины,половине,полцены|треть,трети|четверть,четверти
rw|kimwe cya kabiri,igice cya kabiri,icya kabiri|kimwe cya gatatu|kimwe cya kane
sd|اڌ|ٽيون حصو|چوٿون حصو
sm|afa,ʻafa|vaetolu|vaefa,kuata
sr|половина,половину,половине,пола|трећина,трећину,трећине|четвртина,четвртину,четвртине
sv|hälften,halva,halv,halvt|en tredjedel,tredjedel|en fjärdedel,fjärdedel,trefjärdedelar
sw|nusu|theluthi|robo
ta|பாதி,அரை|மூன்றில் ஒரு|கால் பங்கு,நான்கில் ஒரு
th|ครึ่ง|หนึ่งในสาม|หนึ่งในสี่,เศษสามส่วนสี่
tr|yarı,yarısı,yarısını,yarım|üçte bir,üçte biri,üçte iki|çeyrek,dörtte bir,dörtte biri,dörtte üç
ug|يېرىم,يېرىمى|ئۈچتىن بىر|تۆتتىن بىر,چارەك
uk|половина,половину,половини,половині|третина,третину,третини|чверть,чверті
ur|آدھا,آدھی,آدھے|ایک تہائی,تہائی|چوتھائی
vi|một nửa,nửa|một phần ba,hai phần ba|một phần tư,ba phần tư
yi|העלפֿט,האַלב,האַלבע|דריטל|פֿערטל
yo|ìdajì,àbọ̀,ìlàjì|ìdá mẹ́ta|ìdá mẹ́rin
zh-Hans|一半,半价|三分之一,三分之二|四分之一,四分之三
zh-Hant|一半,半價|三分之一,三分之二|四分之一,四分之三
zu|uhhafu,ingxenye,isigamu|okukodwa kokuthathu|ikota,okukodwa kwesine
"""


# "how many" and "how much": a question that says so asks for a number, whatever the plan calls it
AMOUNTS = """
en|how many,how much
am|ስንት,ምን ያህል
ar|كم,بكم
be|колькі
bg|колко
bn|কত,কতগুলো,কয়টি,কতটি,কতজন
bs|koliko
ckb|چەند
de|wie viel,wie viele,wieviel,wieviele
el|πόσο,πόσα,πόσοι,πόσες,πόσων,πόσους
es|cuánto,cuánta,cuántos,cuántas
fa|چقدر,چند
fil|magkano,ilan,ilang
fr|combien
ha|nawa
he|כמה
hi|कितना,कितनी,कितने
hr|koliko
hu|mennyi,mennyit,mennyibe,hány
id|berapa
it|quanto,quanta,quanti,quante
ja|いくら,何個,何人,何本,何枚,何台,何日,何時間,何円
ko|얼마,몇
ms|berapa
nb|hvor mange,hvor mye
nl|hoeveel
pl|ile,ilu
ps|څومره,څو
pt|quanto,quanta,quantos,quantas
qu|hayk'a,mashkha,machka
ro|cât,câtă,câți,câte
ru|сколько
rw|angahe,bangahe,zingahe,ingahe,kangahe,mangahe
sd|ڪيترو,ڪيترا,ڪيتري
sm|e fia
sr|колико
sv|hur många,hur mycket
sw|ngapi,kiasi gani
ta|எவ்வளவு,எத்தனை
th|เท่าไร,เท่าไหร่,กี่
tr|kaç,ne kadar
ug|قانچە,نەچچە
uk|скільки
ur|کتنا,کتنی,کتنے
vi|bao nhiêu,mấy
yi|וויפֿל,וויפל
yo|mélòó,èló
zh-Hans|多少,几个,几天,几箱
zh-Hant|多少,幾個,幾天,幾箱
zu|malini,zingaki,bangaki,kangaki
"""


def amounts():
    rows = [r.split("|") for r in AMOUNTS.strip().split("\n")]
    assert all(len(r) == 2 for r in rows) and {r[0] for r in rows} == {r.split("|")[0] for r in PARTS.strip().split("\n")}, "every language once"
    return sorted({w for r in rows for w in r[1].split(",")}, key=lambda w: (-len(w), w))


def parts():
    rows = [r.split("|") for r in PARTS.strip().split("\n")]
    assert all(len(r) == 4 for r in rows) and len({r[0] for r in rows}) == len(rows), [r[0] for r in rows if len(r) != 4]
    return {str(n): sorted({w for r in rows for w in r[n - 1].split(",")}, key=lambda w: (-len(w), w)) for n in (2, 3, 4)}


def table():
    rows = [r.split("|") for r in WORDS.strip().split("\n")]
    assert all(len(r) == 12 for r in rows), [r[0] for r in rows if len(r) != 12]
    return [sorted({w for r in rows for w in r[n].split(",")}) for n in range(1, 12)]


if __name__ == "__main__":
    path = os.path.join(ROOT, "catalog", "rian.v1.json")
    with open(path, encoding="utf-8") as f:
        s = f.read()
    line = '  "number_words": ' + json.dumps(table(), ensure_ascii=False) + ",\n"
    s = re.sub(r'  "number_words": .*\n', lambda _: line, s) if '"number_words"' in s else s.replace('  "hour_words": ', line + '  "hour_words": ', 1)
    line2 = '  "part_words": ' + json.dumps(parts(), ensure_ascii=False) + ",\n"
    s = re.sub(r'  "part_words": .*\n', lambda _: line2, s) if '"part_words"' in s else s.replace('  "number_words": ', line2 + '  "number_words": ', 1)
    line3 = '  "amount_words": ' + json.dumps(amounts(), ensure_ascii=False) + ",\n"
    s = re.sub(r'  "amount_words": .*\n', lambda _: line3, s) if '"amount_words"' in s else s.replace('  "part_words": ', line3 + '  "part_words": ', 1)
    with open(path, "w", encoding="utf-8") as f:
        f.write(s)
    print(sum(map(len, table())), "words")
