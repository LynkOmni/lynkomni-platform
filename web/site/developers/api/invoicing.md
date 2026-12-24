# LynkInv

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| invoicing:invoices.read | Reads only |
| invoicing:invoices.write | Makes changes |
| invoicing:credit_notes.write | Makes changes |
| invoicing:tracking.read | Reads only |
| invoicing:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/invoicing/invoices | invoicing:invoices.read |
| GET /v1/invoicing/invoices/{record} | invoicing:invoices.read |
| POST /v1/invoicing/invoices | invoicing:invoices.write |
| POST /v1/invoicing/credit_notes | invoicing:credit_notes.write |

```
curl "https://api.lynkomni.com/v1/invoicing/invoices" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Answer

```json
{
  "records": [
    {
      "id": "sample-1",
      "made_at": 1800000000,
      "changed_at": 1800000000,
      "customer": "sample-4",
      "sale": "sample-5",
      "total_minor": 9000
    }
  ],
  "next": null
}
```

## What your server can hear about

| Notice | Record |
|---|---|
| InvoiceIssued | invoice_id |
| CreditNoteIssued | credit_note_id |
| InvoiceDisputed | invoice_id |
| InvoiceWrittenOff | invoice_id |
| QuoteAccepted | quote_id |
| EInvoiceStateChanged | invoice_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
