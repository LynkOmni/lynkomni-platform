#!/usr/bin/env python3
"""Writes contract/vectors/statements.v1.json from core/statements.py: ts/src/statements.ts must read every case the same way.
    python3 tools/statements_vectors.py"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import statements as S  # noqa: E402

CSV = ('Date,Description,Reference,Money out,Money in,Balance\nDec 03,Deposit GlobalTech,B002,,"$15,000","$135,000.00"\n'
       'Dec 12,TRF PY205,,"($8,500)",,"126,500"\nDec 20,CHQ 298 Steelworks,298,"8,500.00",,118000\n')
SEMI = 'Buchungsdatum;Verwendungszweck;Betrag\n03.12.2026;Gutschrift;15.000,00\n12.12.2026;Überweisung;-8.500,00\n'
US = 'Posted,Payee,Amount,Type\n12/03/2026,GlobalTech,15000.00,DIRECTDEP\n12/31/2026,Bank fee,-150.00,FEE\n'
MT940 = ("{1:F01BANK}\n:20:STMT1\n:25:12345678\n:28C:1/1\n:60F:C261130USD120000,00\n:61:2612031203C15000,00NTRFB002//BK1\n:86:Deposit GlobalTech\n"
         ":61:2612201220D8500,00NCHK298\n:86:Steelworks\n:61:2612311231D150,00NCHGNONREF\n:86:Bank charges\n:62F:C261231USD126350,00\n-}")
OFX = ("OFXHEADER:100\nDATA:OFXSGML\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>\n<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261203120000[-5:EST]<TRNAMT>15000.00<FITID>A1<NAME>GlobalTech\n"
       "<STMTTRN><TRNTYPE>CHECK<DTPOSTED>20261220<TRNAMT>-8500.00<FITID>A2<CHECKNUM>298<NAME>Steelworks<MEMO>Cheque</STMTTRN>\n</BANKTRANLIST><LEDGERBAL><BALAMT>126500.00<DTASOF>20261231</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>")
CAMT = ('<?xml version="1.0"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><Stmt>'
        '<Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy="USD">120000.00</Amt><CdtDbtInd>CRDT</CdtDbtInd></Bal>'
        '<Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy="USD">126500.00</Amt><CdtDbtInd>CRDT</CdtDbtInd></Bal>'
        '<Ntry><NtryRef>B002</NtryRef><Amt Ccy="USD">15000.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><BookgDt><Dt>2026-12-03</Dt></BookgDt><NtryDtls><TxDtls><RmtInf><Ustrd>Deposit GlobalTech</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>'
        '<Ntry><Amt Ccy="USD">8500.00</Amt><CdtDbtInd>DBIT</CdtDbtInd><BookgDt><DtTm>2026-12-20T10:00:00</DtTm></BookgDt><NtryDtls><TxDtls><Refs><ChqNb>298</ChqNb></Refs></TxDtls></NtryDtls></Ntry>'
        '</Stmt></BkToCstmrStmt></Document>')


QIF = "!Type:Bank\nD03/15'26\nT-1,250.00\nN1042\nPOffice Supplies Ltd\nMPaper\n^\nD3/20/2026\nT5000.00\nPCustomer A\n^\n"
TITLED = "Contoso Bank (sample) statement,,\nAccount Payroll,,\nDate,Amount,Reference\n2026-11-28,-12500.00,PAY-NOV\n"
QIF_DAY_FIRST = "!Type:Bank\nD25/03/2026\nT-10.50\nPBank charges\n^\n"


def build():
    return {"version": 1, "description": "Bank statement files (LynkAcc test 001 fix 4). core/statements.py is the reference; ts/src/statements.ts must agree.",
            "amounts": {a: S.read_amount(a) for a in ("$15,000", "($8,500)", "8,500-", "1.234,56", "8500,00", "-150", "310 CR", "45 DR", "abc", "€ 12.50", "0.00", "+20", "")},
            "dates": [{"t": t, "mf": mf, "y": y, "expect": S.read_date(t, mf, y)} for t, mf, y in (("Dec 03", False, 2026), ("Dec 03", False, None), ("2026-12-03", False, None), ("03/12/2026", False, None),
                      ("12/03/2026", True, None), ("12/31/2026", False, None), ("20261203", False, None), ("03 Dec 2026", False, None), ("3-Dec-26", False, None), ("31.12.26", False, None), ("Feb 30 2026", False, None))],
            "csv": [{"text": t, "expect": S.split_csv(t)} for t in (CSV, SEMI, 'a\tb\n"x ""y"""\t2\n')],
            "files": [{"text": t, "mf": mf, "y": y, "expect": S.read(t, mf, y)} for t, mf, y in ((CSV, False, 2026), (SEMI, False, None), (US, True, None), (MT940, False, None), (OFX, False, None), (CAMT, False, None), (QIF, False, None), (QIF_DAY_FIRST, False, None), (TITLED, False, None), ("", False, None))]}


if __name__ == "__main__":
    out = os.path.join(ROOT, "contract", "vectors", "statements.v1.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(build(), f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print("wrote", os.path.relpath(out, ROOT))
