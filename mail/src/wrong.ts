/** Something that cannot be done, with its code. */
export class MailError extends Error { constructor(readonly code: string, readonly detail = "") { super(detail ? `${code}: ${detail}` : code); this.name = "MailError"; } }
