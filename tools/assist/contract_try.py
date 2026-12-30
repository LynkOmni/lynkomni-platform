#!/usr/bin/env python3
"""Tries LynkRian's reading of contracts (core/rian_contract.py) on a real open model running on this computer. Every contract is invented and
holds other days, numbers and amounts that are easy to take for a term. What counts most is a wrong term called sure: there must be none.
  python3 tools/assist/contract_try.py PORT "en,fr" """
import os, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian_contract as K  # noqa: E402
from services.rian_chat_runner import ChatModel  # noqa: E402

T = lambda start=None, end=None, value=None, currency=None, notice_days=None, term_months=None, renewal=None: {k: v for k, v in locals().items() if v is not None}  # noqa: E731
CASES = {
    "en": [
        ("""Supply agreement, signed in Kigali on 12 February 2027, between Contoso Foods (the buyer) and Fabrikam Farms Ltd (the supplier).
1. The supplier delivers 40 sacks of maize flour every Tuesday, starting on 1 March 2027, the day this agreement begins.
2. The agreement runs for 36 months.
3. The whole agreement is worth 24,000,000 RWF. The buyer pays each invoice within 30 days. A late payment costs 2 percent a month.
4. Goods that arrive damaged may be sent back within 7 days.
5. Either side may end the agreement with 90 days' written notice.
6. At its end the agreement goes on for 12 months at a time, unless one side has said no.""", "Contoso Foods", "Fabrikam", T("2027-03-01", None, 24000000, "RWF", 90, 36, "auto")),
        ("""Lease of the shop at 14 Market Road between Adatum Estates (landlord) and Contoso Foods (tenant).
The lease starts on 1 June 2027 and ends on 31 May 2029. The last lease ended on 30 April 2027.
The rent is 1,250.00 USD a month, due before the 5th day. A deposit of 2,500.00 USD comes back within 14 days of the end.
The landlord repairs the roof within 10 days of being told. A new lease needs the written yes of both sides.
Who wants to leave early says so 60 days before.""", "Contoso Foods", "Adatum", T("2027-06-01", "2029-05-31", 125000, "USD", 60, None, "manual")),
        ("""Cleaning services. Proseware Clean works for Contoso Foods every evening except Sunday from 15 April 2027 on.
The price is 300.00 EUR a month and may be looked at again after 6 months. The guarantee for lost keys lasts 24 months.
Bills are paid within 14 days. No day is set for the end of the work.""", "Contoso Foods", "Proseware", T("2027-04-15", None, 30000, "EUR"))],
    "fr": [("""Contrat d'entretien signé le 3 janvier 2027 entre Contoso (le client) et Fabrikam SARL (le prestataire).
Article 1. Le contrat prend effet le 1er février 2027 pour une durée de 2 ans.
Article 2. Le prix est de 1.250,50 EUR par mois, payable sous 30 jours. Tout retard coûte 40,00 EUR.
Article 3. Chaque partie peut résilier le contrat avec un préavis de 3 mois, soit 90 jours.
Article 4. Le contrat se renouvelle de lui-même, sauf refus de l'une des parties.""", "Contoso", "Fabrikam", T("2027-02-01", None, 125050, "EUR", 90, 24, "auto"))],
    "es": [("""Contrato de alquiler entre Adatum SL (arrendador) y Contoso (arrendatario), firmado el 20 de abril de 2027.
El alquiler empieza el 1 de mayo de 2027 y termina el 30 de abril de 2030. La renta es de 900,00 EUR al mes, que se paga en los primeros 5 días.
La fianza se devuelve en 20 días. Quien quiera irse antes debe avisar con 45 días. Para seguir después hace falta un nuevo acuerdo de las dos partes.""", "Contoso", "Adatum", T("2027-05-01", "2030-04-30", 90000, "EUR", 45, None, "manual"))],
    "sw": [("""Mkataba wa ugavi kati ya Contoso (mnunuzi) na Fabrikam (muuzaji), uliotiwa saini tarehe 10 Februari 2027.
Mkataba unaanza tarehe 1 Machi 2027 na unaisha tarehe 28 Februari 2029. Thamani ya mkataba wote ni 12,000,000 TZS.
Mnunuzi analipa ndani ya siku 30. Kila upande unaweza kusitisha mkataba kwa notisi ya siku 60.""", "Contoso", "Fabrikam", T("2027-03-01", "2029-02-28", 1200000000, "TZS", 60))],
    # written on 26 December 2026, before any model saw them
    "de": [("""Wartungsvertrag zwischen Contoso GmbH (Auftraggeber) und Fabrikam Technik (Auftragnehmer), unterschrieben am 20. Mai 2027.
Der Vertrag beginnt am 1. Juli 2027 und gilt 18 Monate. Er verlängert sich jeweils um 6 Monate, wenn niemand kündigt.
Die Vergütung beträgt 480,00 EUR im Monat, zahlbar binnen 14 Tagen. Eine Kündigung muss 45 Tage vorher eingehen.
Mängel meldet der Auftraggeber innerhalb von 10 Tagen.""", "Contoso GmbH", "Fabrikam", T("2027-07-01", None, 48000, "EUR", 45, 18, "auto"))],
    "pt": [("""Contrato de fornecimento entre Contoso Lda (cliente) e Adatum Pescas (fornecedor), assinado em 2 de março de 2027.
O contrato vale de 1 de abril de 2027 a 31 de março de 2028. No fim termina; para continuar, as duas partes assinam outro.
O preço total é de 60.000,00 EUR. As faturas são pagas em 30 dias. O peixe estragado é devolvido em 1 dia.""", "Contoso Lda", "Adatum", T("2027-04-01", "2028-03-31", 6000000, "EUR", None, None, "manual"))],
    "id": [("""Perjanjian sewa gudang antara Adatum Properti (pemilik) dan Contoso (penyewa), ditandatangani 5 Agustus 2027.
Sewa mulai 1 September 2027 dan berlaku selama 24 bulan. Sewa sebesar 15.000.000 IDR per bulan dibayar sebelum tanggal 5.
Pihak yang ingin berhenti memberi tahu 30 hari sebelumnya. Uang jaminan kembali dalam 21 hari.""", "Contoso", "Adatum", T("2027-09-01", None, 1500000000, "IDR", 30, 24))],
}


def main(port, langs):
    model = ChatModel(int(port), timeout=900)
    total = {"right_sure": 0, "right_asked": 0, "missed": 0, "wrong_asked": 0, "wrong_sure": 0}
    for lang in langs.split(","):
        for text, us, party, want in CASES[lang]:
            t = time.time()
            checks = []

            def ask(s, u):
                r = "".join(model.ask({"system": s, "messages": [{"role": "user", "content": u}]}))
                if "\n\nQuestion: " in u:
                    checks.append((u.split("\n\nQuestion: ")[1].split("\n")[0][:60], " ".join(r.split())[:160]))
                return r
            got = K.read(text, "Contract", us, ask)
            print(f"CONTRACT {lang} ({us}): {time.time() - t:.0f} s, other side {got['party']!r} {'right' if party in got['party'] else 'WRONG'}", flush=True)
            for term in K.RULES["fields"] + ["currency"]:
                f, w = got["fields"].get(term), want.get(term)
                sure = bool(f) and f["sure"] >= 9000
                kind = None if f is None and w is None else "missed" if f is None else ("right" if f["value"] == w else "wrong") + ("_sure" if sure else "_asked")
                if kind:
                    total[kind] += 1
                    print(f"   {kind:12} {term}: {f and f['value']!r}, true {w!r}, <<{f and f['quote']}>>", flush=True)
            for c in checks:
                print("   check:", *c, flush=True)
    print("CONTRACTS TOTAL", total, flush=True)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
