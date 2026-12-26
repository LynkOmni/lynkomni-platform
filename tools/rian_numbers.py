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
    with open(path, "w", encoding="utf-8") as f:
        f.write(s)
    print(sum(map(len, table())), "words")
