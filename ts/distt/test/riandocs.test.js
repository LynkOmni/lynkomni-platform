import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { rfRead } from "../src/riandocs.js";
import { readXlsx } from "../src/statements.js";
const file = (n) => new Uint8Array(readFileSync(fileURLToPath(new URL(`../../test/fixtures/rian-docs/${n}`, import.meta.url)))), text = async (n) => { const r = await rfRead(file(n)); assert.ok(r.ok, n); return r.ok ? r.text : ""; };
// The files were made with Word's format (python-docx), LibreOffice, Chromium, ReportLab and Excel's format; the words below are what was put in.
test("Word: every paragraph, and a table row on one line", async () => assert.equal(await text("fr.docx"), "Contrat de bail n° 14\nLe loyer est de 150 000 FCFA par mois, payé le 1er à l'école « Étoile ».\nPréavis : trente jours. Dépôt de garantie : 12,5 % du total.\nItem | Price | Count\nA-1 | 6,500 | 120"));
test("PDF: Russian, Hindi, Chinese and Arabic come out in reading order, figures whole", async () => {
    assert.match(await text("ru.pdf"), /^Договор аренды № 14\nАрендная плата 150 000 в месяц\.\n/);
    assert.match(await text("hi.pdf"), /^किराया समझौता 14\nमासिक किराया 150,000 रुपये है।\n/);
    assert.match(await text("chrome_zh.pdf"), /^租赁合同第14号\n每月租金为150,000法郎，每月1日支付。\n/);
    assert.match(await text("ar.pdf"), /^عقد إيجار رقم 14\n\.?الإيجار الشهري 150,000 فرنك يدفع في اليوم الأول\.?\n/);
    const r = await rfRead(file("rl.pdf"));
    assert.ok(r.ok && r.pages === 2 && r.text === "Invoice INV-7: total 1,250.50 USD, café (net)\n\nPage two: due 2027-01-31");
});
test("PDF: a sentence that runs over two lines is one line again, so Word and PDF of one contract compare the same", async () => { assert.equal((await text("chrome_en.pdf")).split("\n")[2], "The tenant gives 30 days' notice; the deposit (300,000 RWF) comes back within 14 days."); });
test("Excel: every sheet by its name, a percent as it is shown", async () => { assert.equal(await text("b.xlsx"), "Prices & rates\nItem | Price | Tax\nA-1 | 6500 | 18%\n\nStock\nA-1 | 120"); assert.equal((await readXlsx(file("b.xlsx")))[1][1], "6500"); });
test("what cannot be read is said, never guessed", async () => {
    const why = async (b) => { const r = await rfRead(b); return r.ok ? "read" : r.why; }, bytes = (s) => new TextEncoder().encode(s);
    assert.equal(await why(file("locked.pdf")), "locked");
    assert.equal(await why(file("scan.pdf")), "scan");
    assert.equal(await why(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 1])), "kind");
    assert.equal(await why(new Uint8Array(0)), "broken");
    assert.equal(await why(bytes("%PDF-1.4 nothing")), "broken");
    assert.equal(await why(bytes("Rent: 500")), "read");
    const good = file("rl.pdf");
    let seed = 7;
    for (let k = 0; k < 150; k++) {
        const b = good.slice(0, k % 3 ? good.length : 1 + ((k * 97) % good.length));
        for (let i = 0; i < 12; i++) {
            seed = (seed * 48271) % 2147483647;
            b[seed % b.length] = seed & 255;
        }
        await rfRead(b);
    } // damaged files never stop the page
});
