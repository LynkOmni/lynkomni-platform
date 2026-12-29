/** A phone number, an email or a web address inside words that must hold none (LynkJobs' ads, health safety reports); the same in every language and in every script's digits. */
export function ciContact(text: string): "phone" | "email" | "address" | null {
  if (/[^\s@]@[^\s@]+/u.test(text)) return "email";
  const t = text.replace(/\b(asp|vb|ado)\.net\b/giu, "");
  if (/(https?:|www\.)/i.test(t) || /[\p{L}\d-]\.(com|net|org|info|io|app|link|site|online|xyz|me|biz)(?![\p{L}\d.])/iu.test(t) || /[\p{L}\d-]\.[a-z]{2,}\/\S/iu.test(t)) return "address";
  for (const m of text.matchAll(/\p{Nd}[\p{Nd}\s().+\-]{6,}\p{Nd}/gu)) if ((m[0].match(/\p{Nd}/gu) ?? []).length >= 9 && (text[m.index - 1] === "+" || !/^(\p{Nd}{1,3}([.,]\p{Nd}{3})+|\p{Nd}{1,2}([\s]\p{Nd}{3}){1,3})$/u.test(m[0]))) return "phone";
  return null;
}
