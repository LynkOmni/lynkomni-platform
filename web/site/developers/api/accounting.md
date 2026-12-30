# LynkAcc

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| accounting:books.read | Reads only |
| accounting:journal.draft | Makes changes |
| accounting:reports.read | Reads only |
| accounting:tracking.read | Reads only |
| accounting:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/accounting/books | accounting:books.read |
| GET /v1/accounting/books/{record} | accounting:books.read |
| POST /v1/accounting/journal | accounting:journal.draft |

```
curl "https://api.lynkomni.com/v1/accounting/books" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/accounting/journal" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"lines":[{"account":"1000","debit_minor":2500,"credit_minor":0},{"account":"4000","debit_minor":0,"credit_minor":2500}]}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/accounting/books?after= |
| only | GET /v1/accounting/books?only= |

## accounting:books.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| currency | text | No |
| lines | list | No |

## accounting:books.read lines

| Field | Type | Optional |
|---|---|---|
| account | text | No |
| debit_minor | money | No |
| credit_minor | money | No |

## accounting:journal.draft

| Field | Type | Optional |
|---|---|---|
| lines | list | No |
| date | day | Yes |

## accounting:journal.draft lines

| Field | Type | Optional |
|---|---|---|
| account | text | No |
| debit_minor | money | No |
| credit_minor | money | No |

## What your server can hear about

| Notice | Record |
|---|---|
| JournalPosted | journal_id |
| BillApproved | bill_id |
| BillPaymentConfirmed | bill_id |
| ExpenseClaimApproved | claim_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
