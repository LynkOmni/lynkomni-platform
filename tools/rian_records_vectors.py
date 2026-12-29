#!/usr/bin/env python3
"""Writes contract/vectors/rian-records.v1.json from core/rian_records.py and the words of web/rian (--check only compares)."""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_records as R  # noqa: E402
from tools import rian_plans_vectors as PV  # noqa: E402

RECORDS = [["item", "a", "A-1"], ["item", "r5", "Rice 5 kg"], ["item", "r25", "Rice 25 kg"], ["item", "m", "大米"], ["item", "s", "Sugar"], ["item", "c", "Cooking oil"], ["item", "z", "쌀"], ["customer", "Contoso", "Contoso"], ["customer", "Fabrikam Farms", "Fabrikam Farms"],
           ["customer", "Sugar Traders", "Sugar Traders"], ["invoice", "INV-1007", "INV-1007"]]
WAITS = [["track", "1", "Order from Umoja Shop parcel, package, delivery"], ["track", "2", "Repair · Umoja Shop"], ["track", "3", "Queue ticket · City Pharmacy"], ["track", "4", "Order from City Pharmacy parcel, package, delivery"]]
ASKED_WAITS = [("Where is my order?", ["1", "4"]), ("where is my parcel", ["1", "4"]), ("When will my delivery from Umoja arrive?", ["1"]), ("When does my order from Umoja Shop arrive?", ["1"]), ("Is my repair ready?", ["2"]), ("City Pharmacy", ["3", "4"]), ("Cancel my order", None), ("Where is my husband?", None), ("Where is it?", None)]
# (question, what it must find) as people type them
ASKED = {"en": [("How much is A-1?", [["price", "a"], ["stock", "a"]]), ("How much does A-1 cost?", [["price", "a"]]), ("price of rice 5 kg", [["price", "r5"]]), ("how much rice is left", [["stock", "r5"], ["stock", "r25"]]), ("is there any sugar in stock?", [["stock", "s"]]), ("What does Contoso still owe us?", [["owes", "Contoso"]]),
                ("contoso balance", [["owes", "Contoso"]]), ("INV-1007", [["owes", "INV-1007"]]), ("Sugar Traders debt", [["owes", "Sugar Traders"]]), ("A-1", [["price", "a"], ["stock", "a"]]), ("Do we have cooking oil?", [["price", "c"], ["stock", "c"]]), ("How much does fabrikam owe", [["owes", "Fabrikam Farms"]]),
                ("How much do I owe Contoso?", None), ("How much did A-1 cost last week?", None), ("Write a post about our sugar", None), ("sugar supplier", None), ("How much is it?", None), ("how much is A-10?", None), ("price of flour", None), ("What is Contoso's address?", None), ("", None),
                ("Raise the price of A-1", None), ("how many sugar did we sell", None), ("Who is Contoso?", None), ("price of A-1 and sugar", None), ("Is INV-1007 overdue?", [["owes", "INV-1007"]]), ("Is INV-1007 paid?", [["owes", "INV-1007"]]), ("Has Contoso paid?", [["owes", "Contoso"]]), ("When is INV-1007 due?", [["owes", "INV-1007"]]), ("When is Contoso's invoice due?", [["owes", "Contoso"]]), ("Did we pay Contoso?", None), ("Pay INV-1007 tomorrow", None), ("Is Contoso late?", [["owes", "Contoso"]]), ("Is Contoso's invoice overdue?", [["owes", "Contoso"]]), ("Is invoice INV-1007 late?", [["owes", "INV-1007"]]), ("Is the delivery to Contoso late?", None), ("Is the sugar late?", None), ("Who is the customer Contoso?", None), ("Was Contoso late last week?", None)],
         "fr": [("Combien coûte le Sugar ?", [["price", "s"]]), ("Contoso doit combien ?", [["owes", "Contoso"]]), ("Combien je dois à Contoso ?", None), ("La facture INV-1007 est-elle payée ?", [["owes", "INV-1007"]]), ("La facture INV-1007 est-elle en retard ?", [["owes", "INV-1007"]])], "zh-Hans": [("大米多少钱？", [["price", "m"]]), ("大米还剩多少", [["stock", "m"]]), ("我们欠Contoso多少", None)],
         "ko": [("쌀은 얼마예요?", [["price", "z"]]), ("쌀 재고", [["stock", "z"]])], "ja": [("大米の在庫は？", [["stock", "m"]])], "sw": [("Bei ya sugar?", [["price", "s"]])], "de": [("Was kostet Sugar?", [["price", "s"]]), ("Wie viel schulde ich Contoso?", None), ("Ist INV-1007 schon bezahlt?", [["owes", "INV-1007"]]), ("Wann ist INV-1007 fällig?", [["owes", "INV-1007"]]), ("Ist die Rechnung INV-1007 überfällig?", [["owes", "INV-1007"]])],
         "ar": [("كم سعر Sugar؟", [["price", "s"]])], "tr": [("Sugar kaç kaldı?", [["stock", "s"]])], "am": [], "th": []}
OF = {"price": ("A-1", "a"), "stock": ("Sugar", "s"), "owes": ("Contoso", "Contoso")}


DAYS = {"en": ["How much did we sell yesterday?", "sales on Monday", "What were our costs on Friday?", "How much did we sell today?", "How much rice did we sell yesterday?", "sales yesterday and on Monday", "Costs and sales yesterday", "Yesterday", "how much did we sell on saturday", "How much did we sell last week?", "costs last month", "What are our sales this month?", "sales this week", "sales in November", "costs in December", "sales last month and yesterday", "sales in November and December", "last week", "How much did we sell last year?", "sales in November 2024"], "fr": ["Combien avons-nous vendu hier ?", "ventes de lundi", "Combien avons-nous vendu la semaine dernière ?", "Ventes du mois dernier", "Combien avons-nous vendu ce mois-ci ?", "ventes de novembre"], "zh-Hans": ["昨天卖了多少？", "上周卖了多少？", "上个月卖了多少？", "本月销售额"], "ja": ["昨日の売上は？", "先週の売上は？", "今月の売上"], "th": ["เมื่อวานขายได้เท่าไร", "เดือนที่แล้วขายได้เท่าไร"], "sw": ["Jana tuliuza kiasi gani?", "Wiki iliyopita tuliuza kiasi gani?"], "ar": ["كم بعنا أمس؟"], "de": ["Was haben wir am Dienstag verkauft?", "Umsatz gestern", "Was haben wir letzte Woche verkauft?", "Umsatz im November"], "ko": ["어제 매출", "지난주 매출", "이번 달 매출"], "ru": ["Сколько мы продали на прошлой неделе?"], "id": ["Berapa penjualan minggu lalu?"], "vi": ["Hôm qua bán được bao nhiêu?"]}


SOLD = {"en": ["How much rice did we sell last week?", "How many A-1 did we sell yesterday?", "sales of sugar this month", "Rice 5 kg sales in November", "How much sugar did we sell?", "How much did we sell last week?", "How much did we sell to Contoso last week?", "sugar traders sales last week", "costs of sugar last week", "How much flour did we sell last week?", "sales of 5 last week",
               "Did we sell cooking oil on Monday?"], "fr": ["Combien de Sugar avons-nous vendu hier ?"], "de": ["Wie viel Sugar haben wir letzte Woche verkauft?"], "zh-Hans": ["上周卖了多少大米？"], "ko": ["어제 쌀 매출"], "sw": ["Jana tuliuza sugar kiasi gani?"], "ar": ["كم بعنا من Sugar أمس؟"]}


TOP = {"en": ["What did we sell most last week?", "best selling products this month", "top items yesterday", "Which product sold best in November?", "best supplier last week", "What did we sell most?", "How much did we sell last week?", "most expensive sales last week", "bestseller sales today"], "fr": ["Quels produits avons-nous le plus vendus le mois dernier ?", "meilleures ventes de novembre"], "es": ["¿Qué vendimos más la semana pasada?"],
       "de": ["Was haben wir letzte Woche am meisten verkauft?", "Welche Produkte haben wir gestern am besten verkauft?"], "zh-Hans": ["上周卖得最多的商品"], "ja": ["先週一番売れた商品は？"], "ko": ["지난주에 가장 많이 팔린 상품"], "sw": ["Bidhaa gani tuliuza zaidi wiki iliyopita?"], "ar": ["ما أكثر المنتجات مبيعًا الأسبوع الماضي؟"], "ru": ["Что мы больше всего продали на прошлой неделе?"], "id": ["Produk terlaris penjualan minggu lalu"]}


GAIN = {"en": ["What profit did we make last week?", "How much did we earn yesterday?", "profit in November", "How much did we make this month?", "How many bread did we make last week?", "How much did we sell last week?", "profit", "profit from Contoso last week", "profit after costs last month"],
        "fr": ["Quel bénéfice avons-nous fait la semaine dernière ?"], "de": ["Welchen Gewinn haben wir letzten Monat gemacht?"], "es": ["¿Cuánto ganamos ayer?"], "zh-Hans": ["上个月赚了多少？"], "sw": ["Tulipata faida gani wiki iliyopita?"], "ar": ["كم ربحنا الشهر الماضي؟"], "ja": ["先月の利益は？"], "ru": ["Какая прибыль за прошлый месяц?"]}
THAN = {"en": ["Did we sell more than last month?", "costs this week compared to last week", "sales today vs yesterday", "Did we sell more last month?", "Did we sell more than Contoso last month?", "Are sales this month better than last week?", "Is rice more than sugar?", "Did we sell less than yesterday?"],
        "fr": ["Avons-nous vendu plus que le mois dernier ?"], "de": ["Haben wir mehr als letzte Woche verkauft?"], "es": ["¿Vendimos más que el mes pasado?"], "sw": ["Je, tuliuza zaidi ya wiki iliyopita?"], "zh-Hans": ["销售额比上个月多吗？"]}


OWED = {"en": ["How much does everyone owe us together?", "Which invoices are late?", "What do customers owe us in total?", "late invoices", "overdue invoices", "How much do we owe in total?", "What does Contoso owe?", "late", "Which orders are late?", "What do all customers owe since May?"],
        "fr": ["Combien tous les clients nous doivent-ils ?", "Quelles factures sont en retard ?"], "de": ["Welche Rechnungen sind überfällig?"], "es": ["¿Qué facturas están vencidas?"], "sw": ["Ni ankara zipi zimechelewa?"], "zh-Hans": ["哪些发票逾期？"], "ru": ["Какие счета просрочены?"], "ar": ["ما الفواتير المتأخرة؟"]}


DUE = {"en": ["What is due this week?", "Which invoices are due in January?", "due today", "What is due on Friday?", "invoices due this month", "What was due last week?", "What do we owe that is due this week?", "Which delivery is due today?", "What is due?", "sales due this week"], "fr": ["Quelles factures arrivent à échéance cette semaine ?", "Échéance en janvier"],
       "de": ["Welche Rechnungen sind diese Woche fällig?", "Was ist am Montag fällig?"], "es": ["¿Qué facturas vencen esta semana?"], "pt": ["Que faturas vencem hoje?"], "zh-Hans": ["本周到期的发票"], "ja": ["今週期限の請求書"], "ru": ["Какой срок оплаты на этой неделе?"], "tr": ["Bu hafta vadesi dolan faturalar"]}


CASH = [("en",x) for x in ("How much money do we have?","How much money do we have in the bank today?","bank balance","What is our cash balance?","cash sales today","How much money did we make last week?","How much money do customers owe us?","bank balance last month","How much cash did we have on Monday?","Do we owe the bank money?","Send money to Contoso","Is there money for rice?")]+[("fr","Combien d'argent avons-nous en banque ?"),("fr","Quel est notre solde bancaire ?"),("de","Wie viel Geld haben wir auf der Bank?"),("es","¿Cuánto dinero tenemos en el banco?"),("sw","Tuna pesa ngapi benki?"),("zh-Hans","我们银行里有多少钱？"),("ja","銀行の残高は？"),("ru","Сколько денег в банке?"),("pt","Quanto dinheiro temos no banco?"),("ar","كم لدينا في المصرف؟"),("rw","Dufite amafaranga angahe muri banki?"),("tr","Bankada ne kadar para var?")]
AWAY = [("en",x) for x in ("Who is on leave today?","Is anyone off on Friday?","staff on holiday this week","Who is away?","leave it","Who is on sick leave?","Is Ana on leave today?","How many days leave do I have?","Which staff sold most?","leave","Who took money today?")]+[("fr","Qui est en congé aujourd'hui ?"),("de","Wer ist heute im Urlaub?"),("es","¿Quién está de vacaciones esta semana?"),("sw","Nani yuko likizo leo?"),("zh-Hans","今天谁请假？"),("ja","今日休みの人は誰？"),("ru","Кто сегодня в отпуске?"),("ko","오늘 누가 휴가예요?"),("ar","من في إجازة اليوم؟"),("pt","Quem está de férias hoje?"),("rw","Ni nde uri mu kiruhuko uyu munsi?")]
BOOKED = [("en",x) for x in ("What bookings do we have today?","How many bookings do we have this week?","appointments on Friday","What is booked today?","Cancel my booking today","bookings","bookings for Ana today","sales bookings today","bookings last week")]+[("fr","Quels rendez-vous avons-nous aujourd'hui ?"),("de","Welche Termine haben wir heute?"),("es","¿Qué reservas tenemos hoy?"),("sw","Tuna miadi gani leo?"),("zh-Hans","今天有哪些预约？"),("ja","今日の予約は？"),("ru","Какие записи сегодня?"),("ar","ما هي حجوزات اليوم؟")]
SUPPLIERS = ["Kivu Paper", "Kivu Power", "Umoja Foods"]
BILLS = {"en": ["What do we owe Kivu Paper?", "What do we owe Kivu?", "How much do we owe?", "How much do we owe our suppliers?", "Which bills are due this week?", "bills due on Friday", "Which bills are late?", "What do I owe Umoja in January?", "What do the suppliers owe us?", "What does Kivu Paper owe us?", "How much do we owe Contoso?",
                "Pay the bills", "supplier", "Who is our supplier Kivu Paper?", "What do we owe for rice?", "Which invoices are due this week?", "How much did we owe last week?", "Bills and sales this week"], "fr": ["Combien devons-nous à Kivu Paper ?", "Quelles factures sont en retard ?"], "de": ["Was schulden wir Kivu Paper?", "Welche Lieferanten sind überfällig?"],
         "es": ["¿Cuánto debemos a los proveedores?"], "zh-Hans": ["我们欠Kivu Paper多少？"], "ru": ["Сколько мы должны Kivu Paper?"], "sw": ["Tunadaiwa Kivu Paper"], "th": ["เราเป็นหนี้ Kivu Paper"]}


def words(lang):
    w = PV.words(lang)
    return {k: w[k] for k in w if k.startswith(("rn_rq_", "rn_rx_", "rn_ow_away"))}



def files():
    cases = []
    for lang, asked in ASKED.items():
        w = words(lang)
        qs = [q for q, _ in asked] + [w[f"rn_rx_{k}"].replace("{name}", n) for k, (n, _) in OF.items()]
        cases.append({"lang": lang, "asked": [[q, R.find(q, w, RECORDS)] for q in qs]})
    return {"contract/vectors/rian-records.v1.json": json.dumps({"booked": [[l, q, R.booked_asked(q, words(l), "2026-12-26")] for l, q in BOOKED + [("en", "How much money from bookings today?")]], "away": [[l, q, R.away_asked(q, words(l), "2026-12-26")] for l, q in AWAY], "cash": [[l, q, R.cash_asked(q, words(l), "2026-12-26")] for l, q in CASH], "suppliers": SUPPLIERS, "bills": [[l, q, R.bills_asked(q, words(l), "2026-12-26", SUPPLIERS)] for l, qs in BILLS.items() for q in qs], "due": [[l, q, R.due_asked(q, words(l), "2026-12-26")] for l, qs in DUE.items() for q in qs], "owed": [[l, q, R.owed_asked(q, words(l))] for l, qs in OWED.items() for q in qs], "gain": [[l, q, R.gain_asked(q, words(l), "2026-12-26")] for l, qs in GAIN.items() for q in qs], "than": [[l, q, R.than_asked(q, words(l), "2026-12-26")] for l, qs in THAN.items() for q in qs], "top": [[l, q, R.top_asked(q, words(l), "2026-12-26")] for l, qs in TOP.items() for q in qs], "sold": [[l, q, R.sold_asked(q, words(l), "2026-12-26", [[i, n] for k, i, n in RECORDS if k == "item"])] for l, qs in SOLD.items() for q in qs], "days": [[l, q, R.day_asked(q, words(l), "2026-12-26")] for l, qs in DAYS.items() for q in qs], "waits": WAITS, "asked_waits": [[q, R.find(q, words("en"), WAITS)] for q, _ in ASKED_WAITS], "records": RECORDS, "cases": cases}, ensure_ascii=False, separators=(",", ":")) + "\n"}


if __name__ == "__main__":
    for path, body in files().items():
        full = os.path.join(ROOT, path)
        if "--check" in sys.argv:
            if not os.path.isfile(full) or open(full, encoding="utf-8").read() != body:
                print(path, "is out of date: run python3 tools/rian_records_vectors.py"); sys.exit(1)
        else:
            with open(full, "w", encoding="utf-8") as f:
                f.write(body)
