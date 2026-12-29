/** The code to the suggestion form as one path, whole runs of dark squares in a row (used by tools/ideas_qr.mjs and its test). */
import { IDEAS } from "../src/ideas.generated.js";
import { qrMatrix } from "../src/qr.js";
export function ideasQrCode() {
    const address = `https://lynkomni.com${IDEAS.website_path}`, q = qrMatrix(address);
    let path = "";
    q.rows.forEach((row, y) => { for (let x = 0; x < row.length; x++)
        if (row[x]) {
            let n = 1;
            while (row[x + n])
                n++;
            path += `M${x + 4} ${y + 4}h${n}v1h-${n}z`;
            x += n;
        } });
    return { address, size: q.rows.length + 8, path };
}
