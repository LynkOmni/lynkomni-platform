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
| PATCH /v1/accounting/journal/{record} | accounting:journal.draft |

```
curl "https://api.lynkomni.com/v1/accounting/books" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## What your server can hear about

| Notice | Record |
|---|---|
| JournalPosted | journal_id |
| BillApproved | bill_id |
| BillPaymentConfirmed | bill_id |
| ExpenseClaimApproved | claim_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
