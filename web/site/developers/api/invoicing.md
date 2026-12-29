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
      "id": "sample-7",
      "number": "P1",
      "customer": "sample-4",
      "state": "issued",
      "currency": "USD",
      "net_minor": 9000,
      "tax_minor": 0,
      "total_minor": 9000,
      "paid_minor": 0,
      "credited_minor": 0,
      "owed_minor": 9000,
      "issued_at": 1800000000,
      "due_at": 1801209600
    }
  ],
  "next": null
}
```

```
curl -X POST "https://api.lynkomni.com/v1/invoicing/invoices" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"customer":"sample-4","lines":[{"quantity_thousandths":2000,"unit_minor":1250}]}'
```

## Make a list shorter

| Field | Request |
|---|---|
| state | GET /v1/invoicing/invoices?state= |
| after | GET /v1/invoicing/invoices?after= |
| only | GET /v1/invoicing/invoices?only= |

## invoicing:invoices.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| number | text | No |
| customer | text | No |
| state | text | No |
| currency | text | No |
| net_minor | money | No |
| tax_minor | money | No |
| total_minor | money | No |
| paid_minor | money | No |
| credited_minor | money | No |
| owed_minor | money | No |
| issued_at | time | No |
| due_at | time | No |

## invoicing:invoices.write

| Field | Type | Optional |
|---|---|---|
| customer | text | No |
| lines | list | No |
| due_days | whole | Yes |
| taxes | list | Yes |

## invoicing:invoices.write lines

| Field | Type | Optional |
|---|---|---|
| quantity_thousandths | whole | No |
| unit_minor | money | No |
| discount_minor | money | Yes |

## invoicing:credit_notes.write

| Field | Type | Optional |
|---|---|---|
| invoice | text | No |
| amount_minor | money | No |
| reason | text | No |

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
