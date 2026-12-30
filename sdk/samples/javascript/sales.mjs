// Adds up every sale since a day, for each currency. Money stays a whole number in the smallest unit.
import { LynkOmni } from "./lynkomni.mjs";

const kit = new LynkOmni({ base: process.env.LYNKOMNI_BASE || undefined });
const from = process.argv[2], sums = new Map();
for await (const sale of kit.pos.sales.each(from ? { from } : {})) {
  if (sale.voided) continue;
  const sum = sums.get(sale.currency) ?? { sales: 0, total: 0 };
  sum.sales += 1;
  sum.total += sale.total_minor;
  sums.set(sale.currency, sum);
}
for (const [currency, sum] of [...sums].sort()) console.log(`${currency}: ${sum.sales} sales, ${sum.total} in the smallest unit`);
