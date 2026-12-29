# Own apps

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| ops:apps.read | Reads only |
| ops:records.read | Reads only |
| ops:records.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/ops/apps | ops:apps.read |
| GET /v1/ops/apps/{record} | ops:apps.read |
| GET /v1/ops/records | ops:records.read |
| GET /v1/ops/records/{record} | ops:records.read |
| POST /v1/ops/records | ops:records.write |
| PATCH /v1/ops/records/{record} | ops:records.write |

```
curl "https://api.lynkomni.com/v1/ops/apps" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Answer

```json
{
  "records": [
    {
      "id": "sample-11",
      "name": "Sample repair desk",
      "version": 1,
      "tables": [
        {
          "id": "jobs",
          "name": "Jobs",
          "can_write": true,
          "fields": [
            {
              "id": "what",
              "name": "What is broken",
              "kind": "text",
              "required": true,
              "places": 0,
              "choices": [],
              "to": null,
              "worked_out": false
            },
            {
              "id": "hours",
              "name": "Hours",
              "kind": "number",
              "required": false,
              "places": 1,
              "choices": [],
              "to": null,
              "worked_out": false
            },
            {
              "id": "urgent",
              "name": "Urgent",
              "kind": "yes_no",
              "required": false,
              "places": 0,
              "choices": [],
              "to": null,
              "worked_out": false
            }
          ],
          "steps": [
            {
              "id": "new",
              "name": "New",
              "to": [
                "check"
              ],
              "waits_for_person": false
            },
            {
              "id": "check",
              "name": "Check",
              "to": [
                "done",
                "new"
              ],
              "waits_for_person": true
            },
            {
              "id": "done",
              "name": "Done",
              "to": [],
              "waits_for_person": false
            }
          ]
        }
      ]
    }
  ],
  "next": null
}
```

```
curl -X POST "https://api.lynkomni.com/v1/ops/records" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"app":"sample-11","table":"jobs","fields":{"what":"Water pump","hours":25}}'
```

## Make a list shorter

| Field | Request |
|---|---|
| app | GET /v1/ops/records?app= |
| table | GET /v1/ops/records?table= |
| step | GET /v1/ops/records?step= |
| after | GET /v1/ops/apps?after= |
| only | GET /v1/ops/apps?only= |

## ops:apps.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| version | whole | No |
| tables | list | No |

## ops:records.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| app | text | No |
| table | text | No |
| number | whole | No |
| step | text | Yes |
| version | whole | No |
| fields | object | No |
| made_at | time | No |
| changed_at | time | No |

## ops:records.write

| Field | Type | Optional |
|---|---|---|
| app | text | No |
| table | text | No |
| fields | object | No |

## What your server can hear about

| Notice | Record |
|---|---|
| OwnRecordChanged | record_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
