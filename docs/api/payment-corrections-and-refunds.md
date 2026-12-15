# Payment corrections (B01)

B01 gives a recorded settlement the detail a ledger entry needs, and makes it correctable without
rewriting history. It does not move money, settle across groups (B02), or recover a deleted group.

## What a settlement now records

`PaymentResponse` keeps every field it had, including the USD-only `amountCents` alias, and adds
`paidOn`, `method`, `note`, `recordedBy`, `version` and `deletedAt`.

`paidOn` is the user-chosen financial date, separate from the server's `createdAt`, exactly as an
expense separates `spentOn`. Payments recorded before B01 are backfilled from `created_at` at UTC —
their real financial date is unknown and is not invented. The list is ordered by `paidOn` then
`createdAt`, newest first; the dashboard activity feed still orders by `createdAt`.

`method` is one of `CASH`, `BANK_TRANSFER`, `CARD`, `ONLINE`, `OTHER`, defaulting to `OTHER`. It is
descriptive metadata. **Recording, correcting or undoing a settlement here moves no real money** —
it records a transfer the two people made themselves, and the UI says so where a method is chosen.

`recordedBy` is the authenticated requester, independent of who paid. A payment recorded before the
recorder was captured reports `null` rather than a guess.

A settlement has **no viewer-scoped field**. Any member of the group reads exactly the document the
recorder received, `recordedBy` included — there is no redaction by viewer, which is what lets a
payee see a correction the other party made.

Timestamps are **storage-faithful**: `createdAt` is truncated to microseconds before the row is
written, so a create receipt is byte-identical to a later read of the same entry. PostgreSQL
`timestamptz` keeps microseconds and *rounds*, so returning an unrounded `Instant.now()` would make
a receipt disagree with the row it describes by up to a microsecond — and it did, on a
nanosecond-resolution clock. This matters beyond cosmetics: E02 keyed create receipts and the
`ledger_revisions` snapshots store the response document, so a drifting timestamp would make a
stored receipt disagree with the live entry.

## Correction, undo and restore

| Route | Contract |
|---|---|
| `GET /payments/{p}` | active detail with its version |
| `PUT /payments/{p}` | full replace of payer, payee, amount, date, method and note |
| `DELETE /payments/{p}?expectedVersion=` | recoverable undo, 204 |
| `POST /payments/{p}/restore` | restore at the stated version |
| `GET /payments/deleted` | the group's recoverable settlements |
| `GET /payments/{p}/history` | attributable revisions, oldest first |

`expectedVersion` is **always required** on correct, undo and restore. Payments have never carried a
version, so unlike expenses there is no legacy writer to grandfather and no finite cutoff: a missing
version is 400 and a stale one is 409 before any mutation. That is what stops a retried correction
or undo from reversing twice.

Currency is immutable, like an expense's; a `PUT` that states a different one is 409. Payer and
payee must differ and both must be currently active financial participants, otherwise 409 asks for
an explicit re-add — the same historical-participant guard an expense edit applies. Writes serialize
on the group row with every other financial writer under READ COMMITTED.

Every accepted write advances the version by one and writes exactly one revision — `CREATED`,
`CORRECTED`, `DELETED` or `RESTORED` — in the same transaction, carrying the actor, the server time,
the operation id when one was sent, and complete before and after snapshots. The original is
retained; nothing is rewritten. Pre-B01 payments get one `IMPORTED` baseline whose actor is null.

An undone settlement keeps its row and its revisions and is excluded from every balance, obligation,
pairwise view, dashboard total, activity feed and departure check. `operationId` on correct, undo and
restore is attribution, not a replay contract — `expectedVersion` already makes a repeat 409.

## Authorization

Every route is group-scoped and checks membership *before* loading by id, so a non-member gets 403
even for an id that does not exist — 403 before 404, uniformly. Group authorization stays flat, as
it is for expenses: any active member may correct, undo or restore a settlement.
The recorder is captured on every revision, so a flat rule still produces an attributable record.

## Rollout

V20 is additive and backfills `paid_on`; existing amounts, currencies, pairs, recorders and
timestamps are untouched. It also relaxes V9's paired-null operation check to "a keyed row is always
attributable", so the real recorder can be stored on an unkeyed payment.

**Drain old backends before V20 payments are written.** An old binary's payment aggregates have no
`deleted_at` filter, so it counts an undone settlement.

Keep the schema on rollback. Rolling the application back after corrections exist hides
the corrections; recovery is a forward fix, never an
old payment-reading binary. Dropping the columns or tables destroys audit history that exists
nowhere else.

## Refunds removed

The expense refund feature (endpoints, DTOs, balance/obligation/history/search/analytics handling
and `REFUND_*` activity) has been removed from the application. The V20 refund tables and the
`ledger_revisions.refund_id` column remain in the database, unused; do not drop them.
