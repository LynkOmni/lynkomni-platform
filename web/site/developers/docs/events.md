# What your server can hear about

LynkOmni tells your server when a record is new or has changed. A notice carries the record's number only.

| Notice | Permission | Record |
|---|---|---|
| BillApproved | accounting:books.read | bill_id |
| BillPaymentConfirmed | accounting:books.read | bill_id |
| CaseOpened | crm:contacts.read | case_id |
| CaseStateChanged | crm:contacts.read | case_id |
| CheckResultRecorded | check:checks.read | check |
| CheckedIn | attendance:checkins.read | record_id |
| CheckedOut | attendance:checkins.read | record_id |
| ConversationClosed | chat:conversations.read | conversation_id |
| ConversationOpened | chat:conversations.read | conversation_id |
| CreditNoteIssued | invoicing:invoices.read | credit_note_id |
| CustomerRecordCreated | crm:contacts.read | record_id |
| CustomerRecordsMerged | crm:contacts.read | kept_id |
| DealStageChanged | crm:contacts.read | deal_id |
| DocumentSigned | documents:documents.read | request_id |
| EInvoiceStateChanged | invoicing:invoices.read | invoice_id |
| EmulatorConnected | devices:connections.read | device_id |
| EmulatorDisconnected | devices:connections.read | device_id |
| ExpenseClaimApproved | accounting:books.read | claim_id |
| InvoiceDisputed | invoicing:invoices.read | invoice_id |
| InvoiceIssued | invoicing:invoices.read | invoice_id |
| InvoiceWrittenOff | invoicing:invoices.read | invoice_id |
| JournalPosted | accounting:books.read | journal_id |
| MessagePosted | chat:conversations.read | message_id |
| MilestoneReached | projects:tasks.read | milestone_id |
| NegativeStockFlagged | stock:stock.read | product_id |
| OutsideOrderMoved | pos:orders.read | order_id |
| OutsideOrderPlaced | pos:orders.read | order_id |
| OwnRecordChanged | ops:records.read | record_id |
| PaymentStatusChanged | payments:payments.read | payment_id |
| PayoutConfirmed | payments:payments.read | payout_id |
| PayoutFailed | payments:payments.read | payout_id |
| ProductArchived | pos:catalog.read | product_id |
| ProductCreated | pos:catalog.read | product_id |
| ProductUpdated | pos:catalog.read | product_id |
| QuoteAccepted | invoicing:invoices.read | quote_id |
| ReturnRecorded | pos:sales.read | return_id |
| SaleRecorded | pos:sales.read | sale_id |
| SaleVoided | pos:sales.read | sale_id |
| ShiftClosed | pos:shifts.read | shift_id |
| ShiftOpened | pos:shifts.read | shift_id |
| ShipmentCreated | trace:shipments.read | shipment_id |
| ShipmentExceptionRaised | trace:shipments.read | shipment_id |
| ShipmentHandedOver | trace:shipments.read | handover_id |
| SignatureCompleted | documents:documents.read | document_id |
| SignatureDeclined | documents:documents.read | request_id |
| StockAdjusted | stock:stock.read | adjustment_id |
| StockCounted | stock:stock.read | count_id |
| StockReceived | stock:stock.read | stock_receipt_id |
| SurveyAnswerReceived | survey:results.read | answer_id |
| SurveyResultsVerified | survey:results.read | survey_id |
| TallyPublished | voting:results.read | vote_id |
| TaskCreated | projects:tasks.read | task_id |
| TaskStateChanged | projects:tasks.read | task_id |
| TicketCalled | queue:tickets.read | ticket_id |
| TicketIssued | queue:tickets.read | ticket_id |
| TicketLeft | queue:tickets.read | ticket_id |
| TicketServed | queue:tickets.read | ticket_id |
| VoteClosed | voting:votes.read | vote_id |
| VoteOpened | voting:votes.read | vote_id |
| VoteResultCertified | voting:results.read | vote_id |

Read next: https://lynkomni.com/developers/docs/notices.md
