# Payments & Planning Fee Playbook

> Owner: Payments & Planning Fee agent. Last reviewed: 1 Jan 2027.
> Related skills: `razorpay-webhooks`, `verification-before-completion`, `systematic-debugging`.
> Read first: `AGENT_ROSTER.md` (agent 5), `../PLATFORM_V2_API.md` section 2, `../STUD_20_AGENT_AUDIT_2026-12-31.md`, `../../DATABASE_GUIDE.md`.

## Scope

- Client payment models (4 plans + legacy compatibility), server-derived tranche amounts and milestone status.
- Tiered one-time planning fee (client-billed, separate from vendor payout), 3D mode gating.
- Razorpay order creation, payment signature verification, webhook verification/processing, ownership checks.
- Vendor settlement policy: V2 = 100% of accepted quote to vendor; planning fee billed to client separately. No 20% vendor deduction by default.
- Out of scope / not real yet: regulated escrow/nodal account, live RazorpayX payouts (blocked unless configured), automatic date reminders for tranches, GST invoicing.

## Source-of-truth facts (verify against code + tests)

**Payment models** (`eventology_backend/src/services/payment_models.ts`): default `30_50_20`.
| Model | Tranches (key / ratio) | Meaning |
|---|---|---|
| `80_20` | `booking_80` 0.8, `final_20` 0.2 | 80% booking, 20% completion |
| `30_50_20` (default) | `booking_30` 0.3, `production_50` 0.5, `final_20` 0.2 | 30% booking, 50% before production, 20% completion |
| `50_50` | `booking_50` 0.5, `final_50` 0.5 | 50% booking, 50% completion |
| `full_100` | `full` 1.0 | 100% at checkout |
| legacy `legacy_25_50_25` | `deposit_25` 0.25, `pre_event_50` 0.5, `completion_25` 0.25 | old bookings only |

**Planning fee and tiers** (`planning_fee_service.ts`, `stud_tier_policy.ts`):
- Code thresholds: `tier2MinInr = 200_000`, `tier3MinInr = 500_000` (tier_1 < INR 2,00,000; tier_2 INR 2,00,000 to < INR 5,00,000; tier_3 >= INR 5,00,000).
- Code defaults: `tier_1` planningFee 4999, `threeDMode: "none"`; `tier_2` 9999, `"optional"`; `tier_3` 19999, `"included"`. Admin can override in Firestore `config/planning_fees`; missing/invalid tiers fall back to defaults and `source` is `config` or `default`.
- `/api/payments/planning-fee?eventValue=250000` returns `tier_2`, `planningFee: 9999`, `threeDMode: "optional"` with default config; QA and benchmark presets expect 9999 for 250000.
- **Warning: stale comments/labels/docs exist.** `stud_tier_policy.ts` comments and labels still mention INR 12L/15L; some docs/audit prose mention INR 14,999/19,999/119,999. Passing tests assert 200000/500000 and 4999/9999/19999. Always read constants + `planning_fee.test.ts` before changing anything; ask before resolving a product conflict.

**Vendor payout / settlement** (`settlement_service.ts`, `margin_guardian_service.ts`):
- V2 policy: vendor receives 100% of accepted quote; default `platformFeeBps = 0` -> `vendorPoolBps = 10000`, split label `100/0`. Explicit legacy `platformFeeBps` overrides (integer 0-10000) remain accepted for old contracts.
- `margin_guardian_service.ts` constant `DEFAULT_PLATFORM_MARGIN_BPS = 0` (V2). Its `resolvePolicy` doc comment still says "canonical 20%" - stale comment; trust the constant + tests.
- Settlements persist `disbursementStatus: "payout_not_configured"` unless RazorpayX credentials are configured. Internal milestone ledger, not a regulated escrow/nodal account.

**Payment gate**:
- `booking_agent` hard-blocks unless `approvalStatus === "approved"` (audit log event `blocked_no_approval`); it only targets approved venue/vendor ids and the real event/customer.
- `PlanApprovalService`: customer approval queues a plan; admin approval (`approveAndDispatch`) approves and dispatches enquiries; statuses include `pending_admin_approval`, `approved`, `rejected`; rejected plan needs customer resubmit (`PLAN_APPROVAL_REJECTED`).
- Work-order accept recalculates client instalment schedule to accepted total, keeping paid milestones; change deltas go to final unpaid milestone (see `production-work-orders.md`).

## Key endpoints and files

- `GET /api/payments/planning-fee?eventValue=` (public; accepts numbers or strings like `₹13,50,000`; invalid -> 400)
- `GET /api/payments/checkout-quote?packageId=&eventValue=&paymentModel=80_20|30_50_20|50_50|full_100` (public; `totalPayable = packagePrice + planningFee`; `instalments sum to packagePrice`; `planningFeeBilledSeparately: true`)
- `POST /api/payments/create-order` (auth; server derives trusted amount; includes planning fee metadata on order)
- `POST /api/payments/verify` (auth; verifies Razorpay signature and ownership of payment record)
- `POST /api/payments/webhook` (Razorpay webhook; verifies `X-Razorpay-Signature` over raw body; updates payment status; idempotency matters)
- `GET /api/payments/booking/:bookingId` (auth)
- `GET /api/public/packages` / `/:packageId` include `planningFee`, `threeDMode`, `planningTier`
- `GET /api/settlements/margin-policy`; settlement routes/services; `quotation_service.ts`
- `GET /api/agent/tier-policy`, `POST /api/agent/tier-preview`; `POST /api/agent/approve`, `/approve/stream`

**Tests** (`eventology_backend/src/tests/`): `planning_fee.test.ts`, `stud_tier_policy.test.ts`, `booking_payment_checkout.test.ts`, `payment_escrow.test.ts`, `razorpay.test.ts`, `payment_provider_live.test.ts`, `vendor_settlement.test.ts`, `settlement_live_payout.test.ts`, `quotation_workflow.test.ts`, `plan_approval_gate.test.ts`, `margin_guardian.test.ts`, `cancellation_refund.test.ts`, `stud_20_agent_audit.test.ts`.

## Operating checklist

**Before changing any payment logic**
- [ ] Read the model/tranche definitions and tests; never duplicate ratio math in a client or another service - use `getTranchesForModel` and server-derived amounts in integer paise.
- [ ] Confirm whether the change touches client instalments, planning fee, vendor payout, refunds or settlement; these are separate concepts.
- [ ] Check that planning fee is not deducted from vendor payout and `totalPayable = packagePrice + planningFee`.
- [ ] Check tier/3D gating expectations against `planning_fee.test.ts` and benchmark presets (250000 -> tier_2/9999/optional).

**Razorpay**
- [ ] Verify webhook signatures with `Razorpay.validateWebhookSignature(rawBody, signature, RAZORPAY_WEBHOOK_SECRET)` (or HMAC-SHA256 hex over raw body with timing-safe compare). Verify raw body before JSON parsing.
- [ ] Webhook secret is separate from Razorpay API key/secret; missing secret means no valid signature.
- [ ] Treat webhook retries as duplicates: idempotent update by order/payment id; never double-credit milestones.
- [ ] Revenue/verify endpoint: verify signature, then verify the payment record belongs to the caller; never trust client-supplied amount.
- [ ] Handle failure/refund events explicitly; reconcile payment status with milestone ledger.
- [ ] Never log or commit keys/secrets; never run live tests with production credentials or real money.

**Approval and booking gate**
- [ ] No booking/payment order creation until plan approval is `approved` (customer + admin path per service); test the blocked case.
- [ ] Work-order accept is not payment capture; schedule updates preserve paid milestones.
- [ ] Settlement: default 0 bps platform fee / 100% vendor pool; explicit legacy overrides validated 0-10000 bps; payout remains `payout_not_configured` unless RazorpayX is configured.

## Commands and gates

```powershell
cd eventology_backend
npx tsc --noEmit
npx jest --runInBand src/tests/planning_fee.test.ts src/tests/stud_tier_policy.test.ts src/tests/booking_payment_checkout.test.ts src/tests/payment_escrow.test.ts src/tests/razorpay.test.ts src/tests/payment_provider_live.test.ts src/tests/vendor_settlement.test.ts src/tests/settlement_live_payout.test.ts src/tests/quotation_workflow.test.ts src/tests/plan_approval_gate.test.ts src/tests/margin_guardian.test.ts src/tests/cancellation_refund.test.ts
```

```powershell
cd automation
npm run qa     # checks /api/payments/planning-fee?eventValue=250000 planningFee 9999 and packages include planningFee/threeDMode
```

## Known pitfalls from our history

- **Doc/comment drift is real and dangerous here.** (1) Comments/labels in `stud_tier_policy.ts` say INR 12L/15L boundaries while constants/tests use 200000/500000. (2) Some docs/audit prose list planning fees as 14999/19999/119999 while `planning_fee_service.ts` defaults and tests are 4999/9999/19999 (or Firestore config). (3) `margin_guardian_service.ts` `resolvePolicy` comment says "canonical 20%" while V2 constant is 0 bps / 100% vendor. **Source of truth = current constants + passing tests + Firestore config; flag docs conflicts, don't silently edit money numbers.**
- **`80_20` is a client payment model, not an 80/20 vendor margin split.** The audit calls out this confusion; V2 vendor payout is 100%.
- **"Escrow" wording overpromises.** The ledger is internal; live payouts are blocked (`payout_not_configured`) unless RazorpayX credentials exist. No regulated escrow/nodal account.
- **No date enforcement on the production tranche.** `production_50` is not date-gated to event-day pre-production; blocking fulfillment until required tranche paid is still an audit gap.
- **Legacy 25/50/25 bookings exist.** Keep legacy tranche keys working; model inference disambiguates shared keys like `final_20` using stored model and paid milestones.
- **Planning fee is client-side only.** Do not deduct it from vendor payout or fold it into accepted-quote instalments; `planningFeeBilledSeparately: true`.
- **Approval gate is non-negotiable.** `booking_agent` blocks when `approvalStatus !== "approved"`; do not bypass for demos or tests in production paths.
- **Razorpay verification must use raw body.** Parsing/re-serialising JSON before verifying breaks signatures; use timing-safe comparison and verify ownership after signature.
- **Never trust client amounts.** `create-order` derives amount from booking/event/package on the server; test tampered payloads return errors, not discounted orders.
- **Tests must stay offline.** `payment_provider_live.test.ts` and `settlement_live_payout.test.ts` use mocks/fixtures; do not add real keys to make them pass.

## Escalation

- Any change to fee amounts, tier thresholds, ratios, payout policy, Razorpay keys/webhooks, refunds or settlement -> human finance/owner before coding/committing.
- Discrepancy between Firestore `config/planning_fees` and code defaults, or between docs and tests -> record both and ask which is intended.
- Real payment failures, webhook signature failures in production, payout holds -> incident escalation; do not test with real money.

## Reference sources

- `../PLATFORM_V2_API.md` section 2 and work-order schedule section 3
- `../STUD_20_AGENT_AUDIT_2026-12-31.md` (escrow/margin/tier findings and follow-up gaps)
- `../../DATABASE_GUIDE.md` (payments/settlements/config collections)
- `../../automation/README.md` (`planning-fee` QA check)
- skills.sh sources: `https://skills.sh/hookdeck/webhook-skills/razorpay-webhooks` (MIT), `https://skills.sh/obra/superpowers/verification-before-completion`, `https://skills.sh/obra/superpowers/systematic-debugging`
