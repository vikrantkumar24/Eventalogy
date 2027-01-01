# Event Production & Work Orders Playbook

> Owner: Event Production & Work Orders agent. Last reviewed: 1 Jan 2027.
> Related skills: `xlsx`, `verification-before-completion`, `systematic-debugging`.
> Read first: `AGENT_ROSTER.md` (agent 2), `../PLATFORM_V2_API.md` section 3, `../../DATABASE_GUIDE.md`, `../../automation/README.md`.

## Scope

- Deterministic work-order drafts from a plan (vendor and venue formats; no AI-invented prices).
- Quote -> accept/decline -> expiry, admin send, login-gated share, change requests (owner -> vendor revise -> owner approve/reject), version snapshots, client instalment schedule recalculation, notification outbox.
- Showrunner/Run-of-Show and logistics operations (logistics agent, CPM/ROS, dock/curfew, stage cues, live operations) are adjacent production surfaces.
- Out of scope: GST invoice/PO entities (not implemented), real payment capture/escrow on accept, legal contract/e-sign, SMS (disabled).

## Key files, endpoints and data

**API** (`eventology_backend/src/api/work_order_routes.ts`, mounted `/api/work-orders`; every route requires Firebase login):
- `POST /from-plan` (owner/admin): body `{designId?, eventId?, ownerId? (admin only), eventValue?, paymentModel?, schedule?, candidates:[{type:"vendor"|"venue", entityId?, name, external?, title?, contact?}]}`. Returns 201 `{workOrders}`; drafts `version:1`, `status:"draft"`, response window 24h for partners / 36h for external contacts. Initial `rate:0, amount:0`.
- `GET /` (admin all; partner own by partnerId; client own ownerId), `GET /mine?ownerId=`, `GET /:id`, `GET /shared/:token` (login required; invalid/expired 404).
- `POST /:id/quote` (assigned partner/admin): computes `subtotal`, `quotedTotal = subtotal + taxes`; status stays `sent`.
- `POST /:id/accept` (assigned partner/admin): requires a quote; sets `acceptedQuoteTotal`, `status:"accepted"`, recalculates client instalment schedule to accepted total while preserving paid milestones. Expired -> `409 WORK_ORDER_EXPIRED`.
- `POST /:id/decline`, `POST /:id/share` (owner/admin, `expiresInHours?`, returns `{token, path:"/work-order/<token>", expiresAt}`), `POST /expire` (admin; expires overdue `sent` orders).
- Changes: `GET /:id/changes`, `POST /:id/changes` (owner/admin; creates change `pending_vendor`, order -> `change_pending_vendor`), `POST /:id/changes/:changeId/revise` (partner/admin; sets `pending_owner`, order -> `change_pending_owner`), `POST /:id/changes/:changeId/approve` (owner/admin; delta added to final unpaid milestone; bump version; snapshot; order -> `change_approved`), `POST /:id/changes/:changeId/reject`.

**Admin send and outbox** (`platform_admin_routes.ts`, `outbound_message_service.ts`):
- `POST /api/admin/work-orders/:id/send` (admin only, draft only): sets `sent`, `sentAt`, `responseDueAt`; creates share token; sends automated messages; returns `{workOrder, share, outbox}`.
- Channels: `whatsapp` (needs `WHATSAPP_ACCESS_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID`), `email` (Resend via `RESEND_API_KEY` + `EMAIL_FROM`/`NOTIFICATION_EMAIL_FROM`). Missing provider config records `status:"skipped"` with reason `whatsapp_not_configured` / `email_not_configured`. **SMS is disabled** (`SMS_CHANNEL_ENABLED = false`; no SMS outbox records).
- `GET /api/admin/notifications/outbox?status=&workOrderId=` lists outbox records + channel status.

**Data and statuses:** collections `work_orders`, `work_order_versions`, `work_order_changes`, `work_order_shares`, `notification_outbox`. Work-order statuses: `draft | sent | accepted | declined | expired | change_pending_vendor | change_pending_owner | change_approved | cancelled`. Work-order fields include `scopeItems[]` (`itemName, specification?, unit, quantity, rateType, rate, amount, notes?`), `schedule{eventDate?, loadIn?, setup?, show?, strike?}`, `venueDetails?`, `vendorRequirements?`, `subtotal, taxes, quotedTotal, acceptedQuoteTotal`, `paymentSchedule{model,total,milestones[{key,label,ratio,amount,status,paidAt?}],creditAdjustments[]}`, `responseWindowHours`, `responseDueAt`.

**Services and tests:** `work_order_service.ts`, `outbound_message_service.ts`, `notification_delivery_service.ts`, `logistics_agent.ts`, `services/logistics/` (CPM, ROS, dock/elevator, curfew, live ops), `services/ops/stage_cue_engine.ts`. Tests: `eventology_backend/src/tests/work_order.test.ts` (9 cases), `logistics_scheduling.test.ts`, `stage_cue_engine.test.ts`, `curfew_compression.test.ts`, `live_operations_service.test.ts`, `live_operations_no_demo.test.ts`, `live_operations_stream.test.ts`, `call_sheet_export.test.ts`, `fulfillment_workflow.test.ts`, `notification_delivery.test.ts`, `vendor_verification.test.ts`.

## Operating checklist

**Draft -> send**
- [ ] Confirm the design/plan exists and belongs to the requester (or caller is admin).
- [ ] Build dedicated vendor and venue work orders; venue format uses venue layers (`catering/seating/stage/decor`) or a venue-hire line + `venueDetails`; vendor format uses design BOM/objects + `vendorRequirements`.
- [ ] Verify no invented prices: initial `rate:0`, `amount:0`; no AI pricing.
- [ ] Admin send only for `draft`; check `responseWindowHours` (24h partner / 36h external), `sentAt`, `responseDueAt`, share token and outbox records.
- [ ] Check share path `/work-order/<token>` requires login; anonymous access must not show the order.

**Quote -> accept**
- [ ] Assigned partner or admin quotes with item list/taxes; `quotedTotal = subtotal + taxes`.
- [ ] Accept only after a quote exists; recompute `paymentSchedule` to accepted total; verify paid milestones keep their `paidAt`/status.
- [ ] Expired order: accept/quote/decline must return `409 WORK_ORDER_EXPIRED`; run `POST /expire` or rely on read/list lazy expiry.

**Changes**
- [ ] Owner creates change with description and optional delta/updated scope items; order becomes `change_pending_vendor`.
- [ ] Partner revises with `scopeItems`, `revisedTotal`, `notes`; order becomes `change_pending_owner`.
- [ ] Owner approves: delta = revisedTotal - previousAcceptedTotal; add to final unpaid milestone (if final paid, pick last remaining unpaid; never touch paid milestones). If all paid + positive delta, append adjustment milestone; negative delta records credit adjustment. Bump version, write snapshot, set `change_approved`, notify partner. No fresh admin approval required.
- [ ] Owner rejects: change rejected; order returns to `accepted` (or `sent`); nothing confirmed.

**Outbox and operations**
- [ ] Inspect outbox statuses; `skipped` is expected without provider keys. Never claim a message was sent when status is `skipped`/`failed`.
- [ ] For showrunner/ROS: check event timeline, load-in/strike windows, curfew (10:00 PM municipal acoustic cutoff example), dock/elevator constraints, crew stations and emergency holds.
- [ ] Add or update a regression test for every lifecycle bug (Jest with mocked Firestore like existing tests).

## Commands and gates

```powershell
cd eventology_backend
npx tsc --noEmit
npx jest --runInBand src/tests/work_order.test.ts src/tests/logistics_scheduling.test.ts src/tests/stage_cue_engine.test.ts src/tests/curfew_compression.test.ts src/tests/live_operations_service.test.ts src/tests/notification_delivery.test.ts
```

```powershell
cd automation
npm run qa        # includes website-workorder-share login-gate check and admin 401/403 gates
```

## Known pitfalls from our history

- **Share links are login-gated, not public.** `/api/work-orders/shared/:token` requires Firebase login; invalid/expired token -> 404. The QA check `website-workorder-share` verifies a shared link asks for login before showing the order. Do not "fix" by exposing a public route.
- **24h vs 36h windows.** Onboarded partner (`partnerId` present) gets 24h; external-contact-only gets 36h; admin can override `responseWindowHours`. Overdue `sent` orders become `expired` lazily on read/list and via `/expire`.
- **Accept requires a quote.** Calling accept without quote is not a valid shortcut; accept recalcs the client schedule from `acceptedQuoteTotal` and must preserve paid milestones.
- **Paid milestones are immutable.** Change approval never edits paid milestones; all-paid positive deltas append an adjustment milestone, all-paid negative deltas add a credit adjustment. Test this edge case (`work_order.test.ts` covers it).
- **Admin send is draft-only.** Sending an already-sent/accepted order is an error; admin router is mounted before legacy admin routes and requires admin role.
- **Outbox records `skipped`, not failure, when providers are missing.** WhatsApp needs both access token and phone number ID; email uses Resend key + from address. SMS constant is disabled and creates no records.
- **Notifications are best-effort.** Do not block work-order status changes if outbox fails; record the status and surface it.
- **Work-order changes do not require a second admin approval** (by design); if policy changes, escalate rather than adding an unrequested gate.
- **No invoice/PO/GST/PDF contract yet.** Audit section on "Invoicing, Work Orders & PO" says missing; `work_order.test.ts` covers work orders only. Do not invent invoice numbers or tax logic.
- **Acceptance is not payment.** Accepting a work order updates the instalment schedule; it does not capture money. Payment gate/booking approval lives in `payments.md`.
- **Draft from plan is deterministic.** No AI pricing; if you see non-zero initial rates, that's a bug.
- **Test data isolation.** Jest mocks Firestore via helpers/mocks; don't point tests at production `user-data`. `call_sheet_export` route tests had pre-existing mocking issues per audit (baseline before blaming your change).

## Escalation

- Pricing/tax/GST/contract wording, refund/cancellation effects on a work order -> human finance/owner.
- Partner cannot access an assigned order or authorization mismatch -> Admin & Operations/owner.
- WhatsApp/email provider configuration or missing keys -> Hosting & DevOps; record skipped until configured.
- Any change to status machine, share-token rules, or paid-milestone handling -> product/engineering review.

## Reference sources

- `../PLATFORM_V2_API.md` section 3 (complete endpoint/response contract)
- `../../DATABASE_GUIDE.md` (V2 collections and rules)
- `../STUD_20_AGENT_AUDIT_2026-12-31.md` (gaps: invoice/PO, contract/e-sign, expiry cron, RFQ re-dispatch)
- `../../automation/README.md` (QA checks and env)
- skills.sh sources: `https://skills.sh/anthropics/skills/xlsx` (Apache-2.0), `https://skills.sh/obra/superpowers/systematic-debugging`, `https://skills.sh/obra/superpowers/verification-before-completion`
- DEPT-04 production/work-order SOP (Google Drive; company Chrome profile only)
