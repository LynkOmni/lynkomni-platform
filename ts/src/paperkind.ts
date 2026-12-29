/** Papers that people send with a job or a shipment (LynkMotion, LynkTrace): only a picture or a PDF, told by the file itself. */
/** What a file is, from its first bytes: a picture or a PDF, and nothing else. */
export function dwkType(b: Uint8Array): string | null {
  const at = (o: number, ...x: number[]): boolean => x.every((v, i) => b[o + i] === v); if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg"; if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png"; if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp"; return at(0, 0x25, 0x50, 0x44, 0x46, 0x2d) ? "application/pdf" : null;
}
