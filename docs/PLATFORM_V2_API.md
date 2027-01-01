# Eventalogy Platform V2 — API Contract

> Date: **31 Dec 2026** (updated 1 Jan 2027 — added §5 3D design component catalog) · Backend: `eventology_backend` (TypeScript + Express + Firebase Admin, Firestore database `user-data`).
> All routes are under `/api`. Authenticated routes expect `Authorization: Bearer <Firebase ID token>`.
> Admin routes additionally require the caller's `users/{uid}.role === "admin"` (or custom claim `role: "admin"`).
> Output JSON uses `success: true|false`; errors return `{ success: false, error, code? }` plus field details where noted.

## 1. Vendor / Venue Onboarding + Approval + DigiLocker + Inventory

### 1.1 Partner lifecycle
Status flow: `draft -> submitted -> under_review -> approved | rejected`. Rejected partners can edit and resubmit (`POST /api/partner/submit` or `POST /api/partner/register` resets rejected -> draft).

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/partner/register` | partner | Create/update onboarding record `partner_onboarding/{uid}` and draft catalog doc (`vendors/{partner_vendor_<uid>}` or `venues/{partner_venue_<uid>}`) with `approvalStatus:"draft"`, `verified:false`, `status:"draft"` (never public). |
| GET | `/api/partner/me` | partner | Returns `{ partner, documents, inventory }`. |
| POST | `/api/partner/submit` | partner | Validates mandatory VL-01 fields; sets status `submitted`. |
| POST | `/api/partner/documents` | partner | Upload document metadata/content (multipart or JSON). |
| GET | `/api/partner/documents` | partner | List own documents. |
| GET | `/api/partner/documents/:id/download` | partner/admin | Download content (binary) or `{ url }` for URL documents. |
| GET | `/api/partner/digilocker/status` | partner | `{ configured, linked, verified, provider:"digilocker", linkedAt, documents }`. |
| GET | `/api/partner/digilocker/start` | partner | Returns `{ configured:true, url, state, expiresAt }`; `503 { configured:false, code:"DIGILOCKER_NOT_CONFIGURED" }` when env vars are absent. |
| GET | `/api/partner/digilocker/callback?code=&state=` | provider redirect (no Firebase header) | Exchanges code, stores linked docs. Never marks verified without a real provider `verified:true` result. |

**Register / update body** (`POST /api/partner/register`):
```json
{
  "partnerType": "vendor",
  "businessName": "Royal Catering Co",
  "displayName": "Royal Catering",
  "ownerName": "Aarav Sharma",
  "email": "owner@example.com",
  "phonePrimary": "9876543210",
  "phoneSecondary": "9876543211",
  "phoneBackup": "9876543212",
  "whatsapp": "9876543210",
  "entityType": "company",
  "cin": "", "pan": "", "gstin": "22AAAAA0000A1Z5",
  "address": "123 Main Road, Raipur",
  "city": "Raipur", "state": "Chhattisgarh", "pincode": "492001",
  "categoryIds": ["cat_catering"], "subCategories": ["Buffet"],
  "eventTypes": ["et_wedding"], "serviceCities": ["Raipur", "Bhilai"],
  "website": "https://example.com", "socialLinks": { "instagram": "..." },
  "yearsExperience": 8, "bookingTerms": "...", "cancellationPolicy": "..."
}
```
Response: `{ success:true, partnerId:"<uid>", status:"draft", partnerType:"vendor" }`.
`partnerType` is immutable after first registration (`409 PARTNER_TYPE_IMMUTABLE`).

**Mandatory fields validated at submit (`400 PARTNER_VALIDATION_FAILED` with `missingFields[]`):**
`partnerType`, `businessName` (>=2 chars), `ownerName` (>=2 chars), valid `email`, valid `phonePrimary` (10–13 digits), `entityType` (`individual|company`; companies must supply at least one of `cin` / `gstin` / `pan`), `address` (>=5 chars), `city`, `state`, 6-digit `pincode`, non-empty `categoryIds[]`.

**Documents** (`POST /api/partner/documents`):
- Multipart: field `file` + text fields `type`, optional `name`.
- JSON: `{ "type": "id_proof", "name": "aadhaar.pdf", "mimeType": "application/pdf", "size": 12345, "base64": "<base64 or data URL>" }` or `{ "type": "gst_certificate", "url": "https://..." }`.
- Allowed `type`: `id_proof`, `gst_certificate`, `trade_licence`, `fssai`, `psara`, `dgca`, `vehicle_rc`, `fire_permission`, `portfolio`, `other`.
- Max size 15 MB (`413 DOCUMENT_TOO_LARGE`). Storage: Google Cloud Storage when `PARTNER_UPLOAD_BUCKET` is configured (falls back to Firestore chunks on failure), otherwise chunked base64 docs in `partner_document_chunks` (~700 KB chunks). URL documents store metadata only.
- Response `201`: `{ success:true, document:{ documentId, partnerId, type, name, mimeType, size, source, storage, url?, bucket?, objectPath?, chunkCount?, verified:false, ... } }`.

**DigiLocker env names** (see `.env.example`): `DIGILOCKER_CLIENT_ID`, `DIGILOCKER_CLIENT_SECRET`, `DIGILOCKER_REDIRECT_URI`, optional `DIGILOCKER_AUTH_URL`, `DIGILOCKER_TOKEN_URL`, `DIGILOCKER_USER_URL`, `DIGILOCKER_DOCS_URL`. Never commit secrets.

### 1.2 Partner inventory (VL-01 §7)
Collection: `partner_inventory`. Fields: `categoryId, itemName, specification, unit, quantity, rateType (rental|one_time|both), rentalRate, oneTimeRate, rateCover, extraCharge, manpowerIncluded, manpowerCharge, transportIncludedKm, transportCharge, setupTime, strikeTime, stagesIncluded[], photoUrl, licenseRef, notes`.

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/partner/inventory?categoryId=` | partner | List own items. |
| POST | `/api/partner/inventory` | partner | Create item. Requires `categoryId, itemName, unit, quantity>0`, valid rate for `rateType`. `photoUrl` optional for manual create. |
| PUT | `/api/partner/inventory/:itemId` | partner (owner only) | Partial update (merged then re-validated). |
| DELETE | `/api/partner/inventory/:itemId` | partner (owner only) | Delete item. |
| GET | `/api/partner/inventory/template?categoryId=&format=csv\|xlsx` | partner | Downloads template with the 20 headers. CSV `text/csv`; XLSX `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`. |
| POST | `/api/partner/inventory/import` | partner | Multipart `file` or JSON `{ base64, filename?, format?:"csv"\|"xlsx", commit?:boolean, categoryId? }`. |

**Import validation:** every row requires `unit`, `quantity > 0`, a valid rate (`rentalRate` for `rental`, `oneTimeRate` for `one_time`, both for `both`) and **at least one photo** (`photoUrl`, http/https URL). Invalid rows are returned with errors; `commit:true` saves only when `invalid === 0` (otherwise `committed:false, imported:0`).

Import response:
```json
{
  "success": true,
  "rows": [{ "row": 2, "data": { "...": "normalised item" }, "valid": true, "errors": [] }],
  "errors": [{ "row": 3, "field": "photoUrl", "message": "At least one photo is required (photoUrl)." }],
  "summary": { "total": 2, "valid": 1, "invalid": 1, "imported": 0, "committed": false }
}
```

### 1.3 Admin partner review & approval (`/api/admin`, admin role only)
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/admin/partners?status=` | List onboarding records (optional status filter). |
| GET | `/api/admin/partners/:id` | `{ partner, documents, inventory, catalogDoc }`. |
| POST | `/api/admin/partners/:id/approve` | Requires status `submitted|under_review`, complete mandatory fields, and at least one verification document (`id_proof`, `gst_certificate`, `trade_licence`, `fssai`, `psara`, `dgca`) OR DigiLocker `verified:true`. Sets onboarding `approved`, catalog doc `approvalStatus:"approved", verified:true, status:"active", publishedAt`, source `partner_onboarding`. Existing/scraped catalog records are never modified by onboarding flows. |
| POST | `/api/admin/partners/:id/reject` | Body `{ "reason": "..." }` (required). Sets rejected + `rejectionReason`; draft catalog stays non-public. |

Errors: `409 PARTNER_DOCUMENTS_REQUIRED`, `409 PARTNER_NOT_SUBMITTED`, `409 PARTNER_ALREADY_APPROVED`, `400 REJECTION_REASON_REQUIRED`.

### 1.4 Partner leads (`/api/partner-leads`, auth client; unlimited)
- `POST /api/partner-leads` body `{ type:"vendor"|"venue", name, category?, contactPerson?, phone, whatsapp?, city?, notes?, eventId?, userId? }`. Lead `userId` is always the authenticated user's uid (client-supplied `userId` is stored only as `requestedUserId`). Returns `201 { lead }` with `status:"new"`.
- `GET /api/partner-leads/mine` → `{ leads }` (own leads).
- Admin: `GET /api/admin/partner-leads?status=`; `PATCH /api/admin/partner-leads/:id` body `{ status, note? }` with `status` in `new|contacted|interested|onboarding|onboarded|not_interested` (records `statusHistory[]`, `lastNote`).

### 1.5 Public partner suggestions (no auth)
`GET /api/public/partners/suggestions?type=vendor|venue&city=&categoryId=&q=&minCapacity=&maxBudget=&limit=20`

Returns **only** records with `approvalStatus === "approved"` AND `verified === true` AND `status === "active"`. Scraped/unapproved/partial records never appear.
```json
{ "success": true, "items": [
  { "id": "partner_vendor_<uid>", "type": "vendor", "name": "Royal Catering", "categoryIds": ["cat_catering"], "city": "Raipur", "priceFrom": 15000, "image": "https://...", "verified": true }
] }
```
Venues may include `capacity` and `priceFrom`; filters `minCapacity` / `maxBudget` exclude records outside bounds.

## 2. Planning Fee + Tier Gating + 100% Vendor Payout

- Tiers (from `stud_tier_policy`, used by live config and payments): **Tier 1** `< ₹2,00,000`; **Tier 2** `₹2,00,000 – ₹5,00,000`; **Tier 3** `> ₹5,00,000`.
- Flat one-time planning fee defaults (admin-configurable in Firestore `config/planning_fees` → `tiers.{tier_1,tier_2,tier_3}.{planningFee,threeDMode}`):
  - Tier 1 (`< ₹2,00,000`): **₹4,999** one-time, `threeDMode: "none"`
  - Tier 2 (`₹2,00,000 – ₹5,00,000`): **₹9,999** one-time, `threeDMode: "optional"`
  - Tier 3 (`> ₹5,00,000`): **₹19,999** one-time, `threeDMode: "included"`
- **Packages include `planningFee` and `threeDMode`** (along with `planningTier`) on package list/detail responses and checkout quotes; the planning fee is billed to the client separately from the package price.
- **Vendor payout = 100% of accepted quote.** No 20% vendor deduction in the new settlement/work-order flow. The planning fee is billed to the client separately. Explicit legacy `platformFeeBps` overrides remain accepted in settlement/quotation APIs for old contracts (default is now `0` bps → `vendorPoolBps: 10000`, split label `100/0`).
- The 4 payment plans (`80_20`, `30_50_20`, `50_50`, `full_100`) are **client instalment timing only** and never change vendor payout.

| Method | Path | Auth | Response highlights |
|---|---|---|---|
| GET | `/api/payments/planning-fee?eventValue=250000` | public | `{ success:true, tier:"tier_2", tierName:"Tier 2", tierLabel, eventValue:250000, planningFee:9999, currency:"INR", threeDMode:"optional", source:"config"\|"default" }`. Missing/invalid `eventValue` → 400. Accepts numbers or strings like `₹3,50,000`. |
| GET | `/api/public/packages?eventValue=` | public | Each package includes `planningFee`, `threeDMode`, `planningTier`, computed from package `effectivePrice` (or `eventValue` override for all packages). |
| GET | `/api/public/packages/:packageId?eventValue=` | public | Same `planningFee`, `threeDMode`, `planningTier` on the package object. |
| GET | `/api/payments/checkout-quote?packageId=&eventValue=&paymentModel=80_20\|30_50_20\|50_50\|full_100` | public | `{ package:{...,planningFee,threeDMode,planningTier}, packagePrice, planningFee, planningTier, threeDMode, paymentModel, paymentSchedule:{ model, total, milestones:[{key,label,ratio,percent,amount,status}] }, totalPayable, planningFeeBilledSeparately:true }`. `totalPayable = packagePrice + planningFee`; instalments sum to packagePrice. |
| POST | `/api/payments/create-order` | auth | Existing flow; response + order metadata include `planningFee`, `threeDMode`, `planningTier`, `planningFeeBilledSeparately:true`. Planning fee is not deducted from vendor payout. **Optional `workOrderId`** (alone; cannot be combined with `bookingId`/`packageId`): payment timing gate — only the work order owner may create an order, and only when the work order status is `accepted` or `change_approved`. Owner/status checks: 403 `WORK_ORDER_FORBIDDEN`, 404 `WORK_ORDER_NOT_FOUND`, 409 `WORK_ORDER_NOT_ACCEPTED` for draft/sent/expired/declined/pending-change/cancelled (or any non-ready status). Amount = selected (`paymentModel`/`milestoneTranche` optional) or next unpaid milestone of `acceptedQuoteTotal` (`full_100` = full accepted total). `planningFee`/`planningTier`/`threeDMode` are resolved from `acceptedQuoteTotal` via `planning_fee_service` and billed separately (`planningFeeBilledSeparately:true`). Response + payment record/metadata include `workOrderId`, `acceptedQuoteTotal`, `planningFee`. Without `workOrderId`, existing booking/event/package checkout is unchanged. |

## 3. Dynamic Work Orders + Login-Gated Share + Automated Messages

Collections: `work_orders`, `work_order_versions`, `work_order_changes`, `work_order_shares`, `notification_outbox`.

**Work order fields:** `workOrderId, ownerId, eventId?, designId?, type:"vendor"|"venue", partnerId?, entityId?, externalContact?{name,phone,whatsapp?,email?,city?}, title, status, version, scopeItems[{itemName,specification?,unit,quantity,rateType,rate,amount,notes?}], scopeNotes?, scheduleNotes?, aiEnriched?, schedule{eventDate?,loadIn?,setup?,show?,strike?}, venueDetails? (venue format), vendorRequirements? (vendor format), subtotal, taxes, quotedTotal, acceptedQuoteTotal, paymentSchedule{model,total,milestones[{key,label,ratio,amount,status,paidAt?}],creditAdjustments[]}, responseWindowHours, responseDueAt, createdAt, updatedAt`.
Statuses: `draft | sent | accepted | declined | expired | change_pending_vendor | change_pending_owner | change_approved | cancelled`.

**Payment timing gate:** client payment for a work order is allowed only after the vendor accepts it — work order status `accepted` or `change_approved`. Any other status (draft, sent, expired, declined, change pending, cancelled) returns `409 WORK_ORDER_NOT_ACCEPTED` from both `POST /api/payments/create-order` (when `workOrderId` is passed) and `POST /api/work-orders/:id/payment-order`. Only the work order owner can create the order (`403 WORK_ORDER_FORBIDDEN`).

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/work-orders/from-plan` | owner or admin | Body `{ designId?, eventId?, ownerId? (admin only), eventValue?, paymentModel?, schedule?, candidates:[{ type:"vendor"\|"venue", entityId?, name, external?:boolean, title?, contact?:{name,phone,whatsapp?,email?,city?} }] }`. Deterministic drafts (no AI prices; initial `rate:0, amount:0`). Vendor format: scope items from design BOM/objects + `vendorRequirements`. Venue format: venue layers (`catering/seating/stage/decor`) or a venue-hire line + `venueDetails`. Optional AI enrichment when `OPENROUTER_API_KEY`/`GEMINI_API_KEY` is configured: generates concise `title`, `scopeNotes` and `scheduleNotes` only (strict JSON, validated/clamped: title ≤140, scopeNotes ≤600, scheduleNotes ≤400, 12s timeout); it never changes quantities, rates, prices, taxes or totals (`scopeItems` keep `rate:0, amount:0`, draft totals `0`). If no key, the provider errors/times out, or output is invalid, the deterministic builder is used; `aiEnriched:true` only when LLM copy was applied. Returns `201 { workOrders }`; each draft `version:1`, `status:"draft"`, window 24h (partner) or 36h (external). |
| POST | `/api/work-orders/:id/payment-order` | owner only | Body `{ paymentModel?, milestoneTranche?, eventId? (must match work order) }`. Same payment timing gate/amount logic as `create-order` with `workOrderId`: requires status `accepted` or `change_approved` (else `409 WORK_ORDER_NOT_ACCEPTED`), owner only (`403 WORK_ORDER_FORBIDDEN`), missing → `404 WORK_ORDER_NOT_FOUND`. Amount = chosen milestone or next unpaid milestone of `acceptedQuoteTotal` (`full_100` = accepted total). Returns `{ success, orderId, paymentId, amount, currency, isExisting?, workOrderId, paymentModel, milestoneTranche, acceptedQuoteTotal, paymentSchedule, planningFee, planningTier, threeDMode, planningFeeBilledSeparately:true, keyId, isTestMode }`. `workOrderId` saved on the `payments` order record and metadata. |
| GET | `/api/work-orders?status=&type=` | auth | Admin: all. Partner: own by `partnerId` (uid / vendorId / catalog doc id). Client: own by `ownerId`. Auto-marks overdue `sent` work orders as `expired`. |
| GET | `/api/work-orders/mine?ownerId=` | auth | Client owner list (non-admin cannot pass another `ownerId` → 403). |
| GET | `/api/work-orders/:id` | authorized | Owner, assigned partner, or admin. |
| POST | `/api/work-orders/:id/quote` | assigned partner (or admin) | Body `{ scopeItems|items:[...], taxes?, notes? }`. Computes `subtotal`, `quotedTotal = subtotal + taxes`; status stays `sent`. |
| POST | `/api/work-orders/:id/accept` | assigned partner (or admin) | Body `{ quotedTotal?, items?/scopeItems?, taxes?, notes? }`. Sets `acceptedQuoteTotal`, `status:"accepted"`, recalculates client instalment schedule to the accepted total (paid milestones preserved). Requires a quote. Expired → `409 WORK_ORDER_EXPIRED`. |
| POST | `/api/work-orders/:id/decline` | assigned partner (or admin) | Body `{ reason? }`; sets `declined`. |
| POST | `/api/work-orders/expire` | admin | Expires all overdue `sent` work orders; returns `{ expired, count }`. Backup recommendations use existing `vendor_verification_service` when available. |
| POST | `/api/work-orders/:id/share` | owner or admin | Body `{ expiresInHours? }`; creates token in `work_order_shares`; returns `{ token, path:"/work-order/<token>", expiresAt }`. |
| GET | `/api/work-orders/shared/:token` | **Firebase login required** | Resolves token for any authenticated user; no unauthenticated/public route exists. Invalid/expired → 404. |
| GET | `/api/work-orders/:id/changes` | authorized | List change requests. |
| POST | `/api/work-orders/:id/changes` | owner (or admin) | Body `{ description, deltaItems?/updatedScopeItems?, requestedBy? }`. Creates change `pending_vendor`; work order → `change_pending_vendor`; notifies partner. |
| POST | `/api/work-orders/:id/changes/:changeId/revise` | assigned partner (or admin) | Body `{ scopeItems, revisedTotal, notes? }`. Change → `pending_owner`; work order → `change_pending_owner`; notifies owner. |
| POST | `/api/work-orders/:id/changes/:changeId/approve` | owner (or admin) | Computes `delta = revisedTotal - previousAcceptedTotal`; adds delta to the **final unpaid milestone** (if final is already paid, picks last remaining unpaid; never changes paid milestones; if all paid + positive delta appends an adjustment milestone; negative delta with all paid records a credit adjustment). Bumps `version`, applies revised scope/totals, status → `change_approved`, writes version snapshot, notifies partner. **No fresh admin approval required.** |
| POST | `/api/work-orders/:id/changes/:changeId/reject` | owner (or admin) | Body `{ reason? }`. Change → `rejected`; work order returns to `accepted` (or `sent`); nothing confirmed. |

**Response windows / expiry:** `24h` when `partnerId` exists (onboarded partner), `36h` when only an external contact exists. Override via admin send `{ responseWindowHours }`. Overdue `sent` work orders become `expired` on read/list, and accept/quote/decline return `409 WORK_ORDER_EXPIRED`.

**Admin send:** `POST /api/admin/work-orders/:id/send` (admin only) body `{ responseWindowHours? }`. Only `draft` work orders. Sets `sent`, `sentAt`, `responseDueAt`, creates a share token, sends automated messages and returns `{ workOrder, share, outbox }`.

**Automated messages / outbox:** recorded in `notification_outbox` (`outboxId, channel, to, subject?, body, status: queued|sent|skipped|failed, reason?, provider, workOrderId?, changeId?, createdAt, updatedAt, sentAt?`).
- Channels: `whatsapp` (existing `whatsapp_messaging_service`, needs `WHATSAPP_ACCESS_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID`), `email` (Resend via `RESEND_API_KEY` + `EMAIL_FROM`/`NOTIFICATION_EMAIL_FROM`).
- Provider not configured → record `status:"skipped"` with reason `whatsapp_not_configured` / `email_not_configured`.
- **SMS:** constant exported but **disabled / never sent** (`SMS_CHANNEL_ENABLED = false`, future channel; no SMS outbox records are created).
- `GET /api/admin/notifications/outbox?status=&workOrderId=` (admin) lists outbox records + channel status.

## 4. Family Party Co-Planning (in-app only, auth required)

Collections: `planning_parties` (`partyId, code (unique 8-char A-Z0-9), ownerId, name, designId?, eventId?, status:"open"|"locked"|"completed", planPaid, maxMembers, seatLimit, members[{uid,name,email,role:"owner"|"editor"|"viewer",joinedAt}], memberUids[], createdAt, lockedAt?, finalizedAt?, finalizedBy?, completedAt?`) and `party_messages` (`messageId, partyId, senderUid, senderName, senderRole:"owner"|"editor"|"viewer"|"ai", kind:"user"|"ai", text, createdAt`). No public/unauthenticated route. Non-members receive `403 PARTY_FORBIDDEN`.

**Seat entitlement (paid vs unpaid):** one paid event plan includes up to **6 collaborators (owner + 5)**; unpaid parties are limited to **2 (owner + 1)**. `planPaid`, `maxMembers` and `seatLimit` are stored on party records and re-evaluated on `GET /api/party/:id`, `GET /api/party/mine` and `POST /api/party/join` (updates are persisted when the linked event/payment changes). Paid status is derived **only from server-side Firestore data** (client-supplied `planPaid`/`maxMembers` is ignored): the resolver checks the linked `events/{eventId}` payment status/flags, then `payments`, `bookings` and `payment_orders` records matched by the party's linked `eventId` or owner fields (`userId`/`customerId`/`ownerId`/`uid`/`clientId`). Paid shapes accepted tolerantly: status `paid`/`captured`/`confirmed`/`completed`/`partial`, `captured`/`paid` flags, `paidAt`, `paidMilestones` or positive paid amounts. Ownership fields on records must match the party owner; another user's paid event/payment cannot unlock a party. Unpaid full join → `409 PARTY_FULL`; paid plans still cap at 6.

**Shared party chat + Stud AI:** all member roles (`owner`/`editor`/`viewer`) can chat and ask Stud AI while the party is `open` or `locked`; a `completed` party is read-only (GET messages still works; POST message/AI → `409 PARTY_COMPLETED`). Messages are scoped strictly by `partyId` (never shared across parties). AI context is shared for the party and built from the party name, linked design summary (objects, BOM labels/quantities without prices, validation), and recent party messages; the user prompt and AI reply are both saved as `party_messages` (`kind:"user"` / `kind:"ai"`, AI sender `Stud AI`, `senderUid:"stud_ai"`, `senderRole:"ai"`). Prompt max **1500 characters**; message max 2000 characters. When `OPENROUTER_API_KEY`/`GEMINI_API_KEY` is configured, the existing LLM provider is used; otherwise (or on provider error/timeout) a deterministic helpful shared summary fallback is returned. `GET /api/party/:id/messages` returns up to 200 messages ordered ascending by `createdAt`.

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/party` | auth | Body `{ name, designId?, eventId? }`. Creator becomes `owner`; returns `201 { party }` with unique 8-char `code`, plus `planPaid`, `maxMembers` (6 paid / 2 unpaid) and `seatLimit`. |
| GET | `/api/party/mine` | auth | Parties where the user is a member (entitlement refreshed). |
| GET | `/api/party/:id` | member | Party detail (entitlement refreshed on read). |
| POST | `/api/party/join` | auth | Body `{ code, role?:"editor"\|"viewer" }` (default `editor`). Invalid code → 404; locked party → 409 `PARTY_LOCKED`; completed → 409 `PARTY_COMPLETED`; already member → idempotent `alreadyMember:true` (never duplicates); party full at current paid/unpaid seat limit → 409 `PARTY_FULL`. Re-evaluates paid entitlement before seat check. |
| PATCH | `/api/party/:id/members/:uid` | owner | Body `{ role:"editor"\|"viewer" }` or `{ remove:true }`. Owner cannot be changed/removed (400). |
| POST | `/api/party/:id/lock` | owner | Sets `status:"locked"`, `lockedAt`. Blocks joins and design revisions; chat/AI remain available. |
| POST | `/api/party/:id/finalize` | owner | Records `finalizedAt` / `finalizedBy`, sets party `status:"locked"` (idempotent if already finalized; allowed after lock). |
| POST | `/api/party/:id/complete` | owner | Marks the event completed (`status:"completed"`, `completedAt`); room becomes read-only (design, chat and AI writes blocked with 409 `PARTY_COMPLETED`). |
| GET | `/api/party/:id/design` | member | Returns `{ party, design }` for the linked design (any member role can read). |
| POST | `/api/party/:id/design/revision` | owner or editor (viewer → 403 `PARTY_ROLE_FORBIDDEN`) | Body `{ operations:[...], expectedVersion?, label? }` or `{ prompt }`. Reuses `DesignService.reviseDesign` so multiple members edit the same saved plan; bumps design version/revision and history. Locked party → 409 `PARTY_LOCKED`. |
| GET | `/api/party/:id/messages` | member | Returns `{ messages:[{ messageId, partyId, senderUid, senderName, senderRole, kind:"user"\|"ai", text, createdAt }] }` ordered ascending by `createdAt`, limit 200. Read-only history still available on completed parties. |
| POST | `/api/party/:id/messages` | member | Body `{ text }`. Saves a member message (all roles; open/locked allowed; completed → 409 `PARTY_COMPLETED`). Empty → 400 `PARTY_MESSAGE_REQUIRED`; >2000 chars → 400 `PARTY_MESSAGE_TOO_LONG`. Returns `201 { message }`. |
| POST | `/api/party/:id/ai` | member | Body `{ prompt }` (max 1500 chars; empty → 400 `PARTY_AI_PROMPT_REQUIRED`, too long → 400 `PARTY_AI_PROMPT_TOO_LONG`). Builds shared context from party + linked design summary/objects/BOM/validation + recent messages, answers via configured LLM or deterministic fallback, saves user prompt (`kind:"user"`) + AI reply (`kind:"ai"`) to `party_messages`, returns `{ reply, userMessage, message, messages:[userMessage, aiMessage], mode:"llm"\|"fallback" }`. Completed → 409 `PARTY_COMPLETED`. Member-only (`403 PARTY_FORBIDDEN`). |

## 5. 3D Design Component Catalog (`design_components`)

> Added 1 Jan 2027. Official + custom 3D/2D plan components served from the backend so the website builds 3D event scenes from catalog data instead of hardcoded lists.

**Collection:** `design_components` (doc id = `componentId`). Firestore rules: Admin SDK/API only (`allow read, write: if false`). Public reads use the Admin SDK behind `GET /api/public/components/catalog`. Queries filter only on `active == true` (single-field index) and sort/filter in memory (catalog is small), so **no composite index is required**.

**Document schema** (all dimensions in metres, canonical coordinate contract from the 31 Dec 2026 floor-plan research):

```json
{
  "componentId": "table.round.72",
  "name": "72 in (6 ft) Round Banquet Table",
  "category": "table",
  "widthM": 1.83,
  "depthM": 1.83,
  "heightM": 0.76,
  "footprintM2": 2.63,
  "geometry": {
    "kind": "round_table",
    "params": { "diameterM": 1.83, "seats": 10, "useDiameterM": 3.35, "clothDropM": 0.76 }
  },
  "material": { "color": "#f3ede2", "metalness": 0, "roughness": 0.88, "opacity": 1 },
  "tags": ["table", "round", "banquet", "72in", "10-seat"],
  "layer": "seating",
  "has3D": true,
  "has2D": true,
  "symbol": "SYM-TABLE-R",
  "active": true,
  "version": 1,
  "source": "official_catalog",
  "createdAt": "2027-01-01T00:00:00.000Z",
  "updatedAt": "2027-01-01T00:00:00.000Z"
}
```

- **Categories:** `seating, table, stage, truss, lighting, sound, led, power, tent, venue, decor, catering, sanitation, security, av, sfx, photo, registration, barricade, furniture, other`.
- **Layers:** `venue, decor, equipment, seating, catering, power, av` (derived from category when omitted).
- **Sources:** `official_catalog` (seeded) | `custom` (admin-created).
- **Geometry kinds:** `box, cylinder, round_table, rect_table, chair, sofa, stool, stage, riser, steps, ramp, runway, podium, dance_floor, truss_bar, truss_tower, truss_arch, goalpost, roof, tent, pagoda, shamiana, panel, line_array, speaker, subwoofer, microphone, mixer, monitor, dj_console, light, moving_head, followspot, chandelier, blinder, led_wall, screen, projector, generator, distro, cable_ramp, fuel_bund, toilet, toilet_trailer, handwash, bar, counter, buffet, food_stall, arch, mandap, backdrop, entry_gate, floral, centerpiece, planter, signage, photo_booth, registration_desk, security_gate, security_post, first_aid, green_room, barricade, cooler, fan, heater, sfx, other`.
- **`footprintM2` is derived on write:** circle area `π·(w/2)·(d/2)` for `round_table` and `cylinder`, bounding rectangle `w·d` otherwise (3 decimals). Admin-supplied values are recomputed.
- **Per-component cost:** `footprintM2` only — no price or rental rate on catalog rows (pricing comes from vendor inventory/work orders).
- **Soft deactivate:** `active: false` with optional `deactivationReason`; components are never hard-deleted.

### 5.1 Endpoints

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/public/components/catalog?category=&q=&limit=&includeInactive=false` | public | Returns `{ success:true, components:[...], total, categories:[...] }`. **Active only** — `includeInactive=true` is ignored publicly. `category` exact match (lowercase), `q` matches name / componentId / category / kind / symbol / tags (case-insensitive), `limit` default 200 max 500. `total` = filtered count before limit; `categories` = all categories present in the active catalog (stable category order). Response header `Cache-Control: public, max-age=120, s-maxage=300, stale-while-revalidate=600`. |
| GET | `/api/public/components/catalog/:componentId` | public | `{ success:true, component }`; inactive or missing → `404 { success:false, error, code:"COMPONENT_NOT_FOUND" }`. Same cache header. |
| GET | `/api/admin/components?category=&q=&limit=&includeInactive=true` | admin | Lists all components (inactive included by default; `includeInactive=false` hides them). Same response shape. |
| GET | `/api/admin/components/:componentId` | admin | Single component incl. inactive; 404 `COMPONENT_NOT_FOUND`. |
| POST | `/api/admin/components` | admin | Create custom component. Body = schema fields (`componentId` required; `source` defaults `custom`; `version` 1; `active` true; `has3D`/`has2D` true; `layer`/`symbol`/`material` derived defaults). `201 { success:true, component }`. Validation error → `400 COMPONENT_VALIDATION_FAILED` with `errors:[{field,message}]`; duplicate id → `409 COMPONENT_EXISTS`. |
| PUT / PATCH | `/api/admin/components/:componentId` | admin | Partial/full update (merge then re-validate). `material` keys merge with existing; `componentId` is immutable; `version` auto-increments unless supplied; `createdAt` preserved; `updatedAt` refreshed. Activating clears `deactivationReason`. Invalid → 400; missing → 404. |
| DELETE | `/api/admin/components/:componentId?reason=` | admin | **Soft deactivate only** (`active:false`, `deactivationReason` default `deactivated_by_admin`). Returns `{ success:true, component, deactivated:true }`; missing → 404. |

Admin auth: Firebase bearer token + `users/{uid}.role === "admin"` (or custom claim `role: "admin"`). Missing user → `401 UNAUTHORIZED`; non-admin → `403 ADMIN_REQUIRED`.

**Validation rules (create/update):** `componentId` 3–64 chars `^[a-z0-9][a-z0-9._-]{2,63}$`; `name` 2–120 chars; `category` and `layer` from enums; `widthM`/`depthM` 0.05–100 m; `heightM` 0.02–60 m; `geometry.kind` from enum; `geometry.params` JSON object (max 4 levels deep, 64 array items, 60 keys, 4000 chars serialized); `material.color` hex (`#rgb`/`#rrggbb`), `metalness`/`roughness`/`opacity` 0–1; `tags` string array (lowercased, deduped, max 20); `symbol` 2–60 chars `[A-Za-z0-9_.:-]`; `has3D`/`has2D`/`active` booleans; `version` positive integer; `source` `official_catalog|custom`.

### 5.2 Website mapping: geometry → 3D scene (three.js)

Coordinate contract (from the research report §6.1): plan `(x, y, elevation)` → 3D `(x, elevation, −y)`; plan rotation `θ` (degrees CCW from `+X`) → `rotation.y = radians(θ)`. Asset origin = footprint centre on the floor; front faces `−Z` at `θ = 0`.

| `geometry.kind` | three.js construction | Uses `geometry.params` | Material defaults |
|---|---|---|---|
| `round_table` | cylinder top (24 segments) + pedestal/cross base; optional lathe cloth skirt | `diameterM`, `topThicknessM`, `seats`, `clothDropM`, `standing` | `linen` slot, `roughness 0.85–0.9` |
| `rect_table` | box top + 4 legs or draped box skirt | `lengthM`, `depthM`, `topThicknessM` | linen or wood |
| `chair` / `stool` | low-poly instanced chair GLB; fallback box seat + back | `seatHeightM`, `backHeightM`, `style` | theme accent, metalness 0–0.8 |
| `sofa` | merged boxes (base + back + arms); cluster expands child sofas/chairs/table | `seats`, `seatHeightM` | velvet/linen |
| `stage` / `riser` / `runway` | merged box modules + skirt plane; placement `elevation` = stage top | `moduleWidthM`, `moduleDepthM`, `deckHeightM` | `stage_black`, roughness 0.9 |
| `steps` | stacked boxes per step | `steps`, `riseM`, `treadM` | carpet/black |
| `ramp` | wedge/box per 1:12 run | `riseM`, `runM`, `widthM` | metal / mat |
| `dance_floor` | merged thin planes per `tileM` tile at 0.02–0.05 m | `tileM`, `tilesX`, `tilesZ` | `dance_gloss`, roughness 0.12–0.2 |
| `truss_bar` / `truss_arch` / `goalpost` | instanced F34 lattice segment GLB or box LOD at trim height | `lengthM`, `sectionM` (0.29), `spanM`, `trimHeightM` | `metal_truss`, metalness 0.9 |
| `truss_tower` / `roof` | base plate + tower lattice; roof as truss frame + canopy shell | `baseM`, `outriggerM`, `eaveM`, `trimM` | aluminium + PVC |
| `tent` / `pagoda` / `shamiana` | extruded gable/arc roof + ribs per `bayM` (hangar); 4 posts + pyramid roof (pagoda); sagging canopy plane + valance + kanat panels (shamiana) | `spanM`, `lengthM`, `bayM`, `eaveM`, `ridgeM`/`centreM` | `tent_white` PVC (double-sided), shamiana fabric |
| `backdrop` / `panel` | plane/box with fabric folds or flat panel; pipe & drape bay adds base plates | `bayWidthM`, `heightM`, `panelType`, `thicknessM` | drape fabric, roughness 0.9 |
| `led_wall` / `panel` (LED cabinet) | frame box + emissive front plane tiled by 0.5 m cabinets | `cabinetM`, `pixelPitchMm`, `bottomClearanceM` | `led_emissive` (emissive 1.5–3), matte frame |
| `screen` / `projector` | white matte screen plane + frame; projector box on truss/riser | `widthM`, `heightM`, `aspect`; `lumens`, `throwRatio` | white roughness 0.85 / black |
| `line_array` | curved/stacked trapezoid boxes + bumper; flown at trim height | `boxes`, `elementWidthM`, `minBottomHeightM` | `steel_black` |
| `speaker` / `subwoofer` / `monitor` | instanced box + grille; tripod stand (pole + base disc); wedge prism | `role`, `standBaseDiameterM`, `driverInch` | black, grille texture |
| `light` / `moving_head` / `followspot` / `chandelier` / `blinder` | low-poly body + clamp; emissive lens; optional additive cone for 2–4 selected fixtures only | fixture-specific params | black body + emissive lens |
| `projector` / `microphone` / `mixer` / `dj_console` | box body + props (faders/stands) | `channels`, `riserHeightM`, etc. | black/wood |
| `generator` / `distro` / `fuel_bund` | canopy box with louvres + skid/bund; hazard decal; optional 15 m setback ring in safety view | `kva`, `fencedZoneM`, `minSetbackFromStageGuestsM`, `trailer` | grey metal + yellow hazard |
| `cable_ramp` | low box with channel stripes | `lengthM`, `channels` | yellow hazard |
| `toilet` / `toilet_trailer` / `handwash` | rounded box + roof cap + door line; trailer adds steps/wheels | `accessible`, `stations` | blue/white plastic |
| `bar` / `counter` / `buffet` / `food_stall` | merged body + top + front skirt; optional chafing dishes/bottles | `lengthM`, `doubleSided`, `stations`, `servesGuests` | wood/linen/metal |
| `arch` / `mandap` / `entry_gate` | platform (riser) + 4 pillars + canopy/drape + instanced floral clusters; hero asset with LOD1 | `pillars`, `riserM`, `clearHeightM`, `spanM` | gold/wood + marigold/rose floral palette |
| `floral` / `centerpiece` / `planter` | low-poly vase/pot + 6–8 instanced flower/leaf clusters or billboard cards | `heightM`, `flowers`, `potDiameterM` | marigold/rose/jasmine/leaf, roughness 0.8 |
| `signage` | box/panel with text plane (reads event name from the brief) | `style`, `panels`, `textTemplate` | cream/dark wood |
| `photo_booth` | backdrop frame + floor decal circle for 360° booth; queue zone drawn in 2D | `backdropWidthM`, `useWidthM`, `clearDiameterM` | themed fabric |
| `registration_desk` | merged counter box + top + tablets | `lanes`, `tablets`, `accessible` | linen/laminate |
| `security_gate` / `security_post` | arch frame (2 posts + lintel); booth box with monitor | `passageWidthM`, `laneZoneM` | white metal / cream |
| `first_aid` / `green_room` | floor zone + walls/label; capacity tag in 3D | `areaM2`, `capacity` | cream, green cross label |
| `barricade` | heavy barrier frame instanced per 2 m segment; gate shows swing arc | `segmentLengthM`, `gate`, `style` | steel black/metal |
| `cooler` / `fan` / `heater` | box unit + front grille; fan adds stand + mist cone | `coolingTons`, `misting`, `outputKw` | white metal / steel |
| `sfx` | marker + optional particle preview + translucent safety cylinder (radius `safetyRadiusM`) shown only in safety/AV view; never auto-runs particles | `safetyRadiusM`, `effectHeightM`, `requiresPermit`, `requiresLicensedOperator` | orange/red hazard, 15–25% opacity |
| `box` / `cylinder` / `other` | generic box or cylinder from `widthM/depthM/heightM` | `role` | `material` as stored |

- **2D sync:** `has2D` + `symbol` (e.g. `SYM-TABLE-R`, `SYM-TABLE-RECT`, `SYM-CHAIR`, `SYM-STAGE`, `SYM-TRUSS`, `SYM-LINEARR`, `SYM-SPKR`, `SYM-LEDW`, `SYM-LIGHT`, `SYM-GEN`, `SYM-CABLE`, `SYM-TOILET`, `SYM-TOILET-ADA`, `SYM-BAR`, `SYM-BUFFET`, `SYM-KITCHEN`, `SYM-REGN`, `SYM-WTMD`, `SYM-GREEN`, `SYM-FIRST-AID`, `SYM-MANDAP`, `SYM-BACKDROP`, `SYM-TENT`, `SYM-BARRIER`, `SYM-DANCE`, `SYM-SFX`, `SYM-PHOTO`, `SYM-COCKTAIL`, `SYM-SOFA`, `SYM-RAMP`, `SYM-STEP`, `SYM-PODIUM`, `SYM-STAGE-BOX`, `SYM-FOH`, `SYM-DECOR`, `SYM-COMPONENT`, `SYM-CLEAR`, `SYM-DOOR-EXIT`) drive the 2D vector plan; `layer` places it on the matching plan layer group. `has2D:false` hides it from 2D; `has3D:false` hides it from 3D.
- **Frontend contract:** the website treats `geometry.params` as optional hints and ignores unknown keys. Placement-specific transforms (`x, y, rotation, elevation`) stay in the plan model; the catalog is read-only asset metadata.

### 5.3 Seed catalog

- Command: `npm run seed:design-components` (dry-run default: validates every spec locally, **no Firestore reads/writes**) · `npm run seed:design-components -- --apply` (writes/merges).
- **174 official components** across seating, tables, furniture, stage, truss, LED, AV, lighting, sound, power, sanitation, tents, venue/BOH/climate, decor, catering, registration, security, barricade and SFX. Dimensions follow the research report (e.g. 48" round = 1.22 m, 60" = 1.52 m / 8 seats, 72" = 1.83 m / 10 seats, 84" = 2.13 m, F34 truss segments 1/2/3/4 m at 0.29 m section, 4×4 ft and 4×8 ft stage decks, hangar/pagoda/shamiana tent stock sizes, 100/250/500 kVA generators, ADA toilet turning circle 1.52 m, SFX 3 m hard zone).
- Idempotent + non-destructive: creates missing docs (`source:"official_catalog"`, `active:true`, `version:1`); existing docs are **never overwritten** — only missing top-level/nested fields are merged back, so admin edits (`name`, dimensions, `active:false`, `version`) are preserved. Re-running `--apply` reports all `unchanged`.
- Tests: `src/tests/design_component_catalog.test.ts` (normalization, validation, seed dry-run/apply/idempotency/merge, public + admin HTTP routes/auth). Existing `/api/design/components` custom AI components (`event_design_components`) are unchanged.

## 6. Database / Env / Migration Notes

- Seed script: `npm run seed:platform-v2` (dry run, no Firestore reads/writes) / `npm run seed:platform-v2 -- --apply`.
  - Adds missing active categories only if absent: `cat_legal_licensing` (Legal & Licensing), `cat_digital_marketing` (Digital Marketing), `cat_props_costumes` (Props & Costumes), `cat_sfx_fireworks` (SFX & Fireworks). Existing or inactive categories are never touched.
  - Seeds `config/planning_fees` defaults; existing admin values are preserved (only missing tiers filled).
- Indexes: `eventology_app/firestore.indexes.json` now 66 indexes (added `partner_onboarding(status,updatedAt)`, `partner_leads(status,createdAt)` + `(userId,createdAt)`, `partner_documents(partnerId,createdAt)`, `partner_inventory(partnerId,categoryId)`, `work_orders(ownerId,updatedAt)`, `(partnerId,updatedAt)`, `(partnerId,status)`, `(status,responseDueAt)`, `work_order_changes(workOrderId,createdAt)`, `planning_parties(memberUids CONTAINS,createdAt)`, `planning_parties(members CONTAINS,createdAt)`).
- New V3 collection `party_messages` is Admin SDK/API only; its list query (`partyId ==` + `orderBy("createdAt","asc")`) needs a composite index `party_messages(partyId ASC, createdAt ASC)` added to `eventology_app/firestore.indexes.json` before production deploy (not deployed in this change).
- Rules: `eventology_app/firestore.rules` — all new collections are Admin SDK/API only (`allow write: if false`); safe read patterns only for owner/member/admin (see rules comments).
- **3D design component catalog (1 Jan 2027):** collection `design_components` with 174 seeded official components; public endpoints `/api/public/components/catalog` + `/api/public/components/catalog/:componentId`; admin CRUD `/api/admin/components`; seed `npm run seed:design-components` (dry-run default) / `-- --apply`; `design_components` added to `firestore.rules` as Admin SDK/API only (`allow read, write: if false`) and needs no composite index (single-field `active == true` query). Not applied to live Firestore in this change.
- New env names (documented in `eventology_backend/.env.example`): `PARTNER_UPLOAD_BUCKET`, `DIGILOCKER_CLIENT_ID`, `DIGILOCKER_CLIENT_SECRET`, `DIGILOCKER_REDIRECT_URI`, `DIGILOCKER_AUTH_URL`, `DIGILOCKER_TOKEN_URL`, `DIGILOCKER_USER_URL`, `DIGILOCKER_DOCS_URL`, `EMAIL_FROM`.

## 6. Plan Quality Advisor (deterministic design review + upsell)

Service: `eventology_backend/src/services/design/plan_quality_advisor_service.ts` (`buildPlanQualityAdvice`, `PlanQualityAdvisorService.adviseDesign`, `PLAN_QUALITY_ADVISOR_THRESHOLDS`). Deterministic rule engine — no LLM, no network beyond reading the saved design and `config/planning_fees`; pure analysis runs in well under 100 ms after the design read. Works for all event types and sizes (tiny 20–50 guest parties through 5,000+ grand weddings) and respects the client's budget/tier.

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/design/:id/advisor` | owner or admin | Reviews saved design `:id` via `DesignService.getDesign` + owner check (non-owner → `403 DESIGN_FORBIDDEN`, missing → `404 DESIGN_NOT_FOUND`). Optional JSON body `{ eventValue?, budget?, guestCount? }`; omitted values fall back to the saved design fields (`eventValue`/`budget`, `guestCount`). `budget` is an alias of `eventValue`; `eventValue` wins if both are sent. Amounts accept numbers or Indian currency strings like `"₹3,50,000"`. Invalid values → `400 ADVISOR_INPUT_INVALID` (`code`; e.g. non-positive `guestCount` or unparseable budget). |
| POST | `/api/design/advisor` | owner or admin | Same result; body must include saved `designId` plus optional `eventValue`/`budget`/`guestCount`. Direct unsaved plan JSON is rejected (`400 DESIGN_ID_REQUIRED`) so ownership can always be checked. |

**Success response (`200`):**
```json
{
  "success": true,
  "advisor": {
    "designId": "design-adv-1",
    "score": 97,
    "grade": "A",
    "feasible": true,
    "summary": "Plan scores 97/100 (A) and passes the blocking checks. 4 suggestion(s), 0 high priority.",
    "checks": [
      { "id": "ROOM_TOO_LARGE", "severity": "info", "title": "Room is much larger than needed", "message": "..." }
    ],
    "suggestions": [
      {
        "id": "downsize_room",
        "type": "room",
        "title": "Right-size the room to about 8m × 9.5m",
        "message": "...",
        "priority": "medium",
        "action": { "kind": "resize_room", "params": { "recommendedWidthM": 8, "recommendedLengthM": 9.5, "downsize": true } }
      }
    ],
    "room": {
      "areaM2": 500, "requiredAreaM2": 54, "areaPerGuestM2": 16.67,
      "recommendedWidthM": 8, "recommendedLengthM": 9.5, "capacityStatus": "spacious"
    },
    "budget": {
      "eventValue": 300000, "estimatedMin": 74500, "estimatedMax": 232500,
      "status": "premium", "currency": "INR", "planningFee": 9999,
      "tier": "tier_2", "threeDMode": "optional", "notes": ["..."]
    },
    "composition": {
      "countsByType": { "stage": 1, "tables": 4, "buffet": 1, "foh": 1, "bar": 1, "dance_floor": 1, "photo_booth": 1 },
      "missingEssentials": [],
      "ratios": { "seatingCapacityPerGuest": 1.07, "tablesPer100Guests": 13.33, "toiletsPer100Guests": 0, "barsPer100Guests": 3.33, "buffetPer100Guests": 3.33, "objectFootprintRatio": 0.11, "avgSeatsPerTable": 8 }
    },
    "alternatives": [
      { "title": "Right-sized room for 30 guests", "summary": "...", "room": { "widthM": 8, "lengthM": 9.5 }, "layoutMode": "banquet", "estimatedBudget": 74500, "rationale": "..." }
    ]
  },
  "thresholds": { "version": "plan-quality-advisor-2027-01-01", "codeProfile": { "mmPerPerson": 5.08, "...": "..." }, "areaPerGuestM2": { "...": "..." }, "budgetBandsInr": { "...": "..." } }
}
```

**Field notes**
- `score` `0..100` (capacity 30, safety/egress/validation 25, composition 20, budget 15, tier/3D 10); grades `A ≥ 90`, `B ≥ 75`, `C ≥ 60`, `D ≥ 45`, `F < 45` (same scale as the architect benchmark). `feasible` = no error-severity checks (cramped room, seating capacity shortfall, egress count/width/leave-one-out failures, validator errors, missing critical layout zones).
- `checks[].severity`: `error | warning | info`; deterministic ids such as `ROOM_TOO_SMALL`, `ROOM_TOO_LARGE`, `SEATING_CAPACITY_LOW`, `VALIDATION_ERRORS`, `VALIDATION_WARNINGS`, `EGRESS_EXIT_COUNT_LOW`, `EGRESS_WIDTH_LOW`, `EGRESS_LEAVE_ONE_OUT_LOW`, `EGRESS_EXIT_TOO_NARROW`, `AISLE_TOO_NARROW`, `FLOOR_DENSITY_HIGH`, `ESSENTIAL_<KEY>`, `GRAND_WEDDING_TABLES`, `GRAND_WEDDING_STAGE`, `GRAND_WEDDING_CROSS_AISLES`, `GRAND_WEDDING_EGRESS`, `BUDGET_UNSET`, `BUDGET_LOW`, `BUDGET_OK`, `BUDGET_PREMIUM`, `PLANNING_FEE_TIER`, `TIER_MISMATCH`.
- `suggestions[].type`: `room | layout | budget | venue | components | upgrade`; `priority`: `high | medium | low` (sorted high first). `action.kind`: `resize_room | change_layout | reduce_guests | add_price | add_components | change_budget | upgrade_3d` with params for client-side apply/upsell flows.
- `room.capacityStatus`: `cramped | ok | spacious`. Planning area bands (m²/guest, min–recommended): banquet 1.8–2.1, cabaret 1.4–1.7, theatre 0.75–1.0, classroom 1.4–1.8, cocktail 0.9–1.3, standing 0.65–0.8, exhibition 0.9–1.2; open ground ×1.2; `spacious` when area/guest exceeds 2× recommended. `recommendedWidthM`/`recommendedLengthM` give the exact resize (or right-size) target.
- `budget.status`: `unset | low | ok | premium` (compare optional `eventValue` with the planning range; `low` when below `estimatedMin`, `premium` when ≥ `estimatedMax × 1.15`). `estimatedMin`/`estimatedMax` are calibrated planning estimates in INR (per-guest band + fixed set-up + placed production items) — **not vendor quotes**. `tier`/`planningFee`/`threeDMode` come from `planning_fee_service` (Tier 1 `< ₹2,00,000` → ₹4,999 / `none`; Tier 2 `₹2,00,000–₹5,00,000` → ₹9,999 / `optional`; Tier 3 `≥ ₹5,00,000` → ₹19,999 / `included`; admin `config/planning_fees` respected). When budget is `unset`, the tier is shown from the estimated minimum.
- `composition.countsByType` classifies objects by label/type (stage, mandap, tables, seating, standing_area, buffet, bar, toilets, generator, tent, led_wall, foh, registration, green_room, security, first_aid, food_stall, exhibition_booth, dance_floor, photo_booth, decor, entry, truss, pa, power, other). `missingEssentials` lists zones below the per-event/layout/open-ground requirement (small events included; grand weddings ≥ 1,000 guests also need mandap, decor, entry, registration, green room, security, 10-seat tables, scaled stage, cross aisles, bars/buffet/toilets ratios and egress ≥ guest count × 5.08 mm total width).
- `alternatives`: at least two briefs (e.g. same guests in the recommended bigger/right-sized room, and a budget-fit / lighter-layout / fewer-guest or premium-upgrade option) with optional `room`, `layoutMode`, `estimatedBudget`, `rationale`.
- `thresholds`: frozen snapshot of the rules/constants used (code profile, area bands, budget bands, grand-wedding ratios, scoring weights). Planning checks only — not a fire-safety, structural or occupancy certificate; estimates are not quotes.
