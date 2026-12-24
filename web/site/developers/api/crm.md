# LynkCRM

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| crm:contacts.read | Reads only |
| crm:contacts.write | Makes changes |
| crm:partners.registrations.write | Makes changes |
| crm:partners.updates.read | Reads only |
| crm:tasks.write | Makes changes |
| crm:tracking.read | Reads only |
| crm:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/crm/contacts | crm:contacts.read |
| GET /v1/crm/contacts/{record} | crm:contacts.read |
| POST /v1/crm/contacts | crm:contacts.write |
| PATCH /v1/crm/contacts/{record} | crm:contacts.write |
| POST /v1/crm/partners.registrations | crm:partners.registrations.write |
| PATCH /v1/crm/partners.registrations/{record} | crm:partners.registrations.write |
| GET /v1/crm/partners.updates | crm:partners.updates.read |
| GET /v1/crm/partners.updates/{record} | crm:partners.updates.read |
| POST /v1/crm/tasks | crm:tasks.write |
| PATCH /v1/crm/tasks/{record} | crm:tasks.write |

```
curl "https://api.lynkomni.com/v1/crm/contacts" \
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
      "name": "Sample customer"
    }
  ],
  "next": null
}
```

## What your server can hear about

| Notice | Record |
|---|---|
| CustomerRecordCreated | record_id |
| CustomerRecordsMerged | kept_id |
| DealStageChanged | deal_id |
| CaseOpened | case_id |
| CaseStateChanged | case_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
