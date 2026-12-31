# Eventalogy — Competition Pitch Deck Script

**Create AI Agents Championship · Dubai 2027**
**Version:** 31 Dec 2026 · base `4fe6aa6` (branch `docs/competition-deck`)

**Companion HTML deck:** `docs/competition/Eventalogy_Pitch_Deck_2026-12-31.html` (14 slides, 16:9, keyboard-navigable)
**PDF:** `docs/competition/Eventalogy_Pitch_Deck_2026-12-31.pdf` (14 landscape pages, 960 × 540 pt / 13.333 × 7.5 in, generated from the HTML with Chrome headless)

**How to present the HTML:** open in Chrome, use ← / → (or Space, PageUp/PageDown, Home/End, number keys 1–9) to move, `F` for fullscreen. Screen mode scales the 1280 × 720 stage to the window; print/PDF exports every slide at 16:9 with no navigation chrome. `?bare=1` hides navigation for clean screen capture. The HTML is self-contained: fonts, logo, preview images and styles are embedded — no network call is needed.

> **Honesty rule for this deck:** every number on a slide is sourced from the repo, the live competition page, or a dated test/audit. Planned work is labelled **Planned**. The competition Demo Sandbox is labelled **Demo Sandbox (Sample Data)**. No customer names, testimonials, revenue, active users, funding amount or live customer price are invented.

---

## Disclosure legend (use these exact labels)

| Label | Meaning |
|---|---|
| **Demo Sandbox (Sample Data)** | The sample walkthrough at `/competition#demo`. Uses curated sample venues, partners, layouts and milestone examples. Does not read production Firestore, does not process real payments. |
| **Test mode** | The 25/50/25 Escrow Curve in the demo. No checkout, no payment capture, no real money moves. Not the production default. |
| **Pilot / model pricing only** | Any currency figure is published starter-plan pricing or a modelled AI-cost estimate — not revenue and not a live customer price. |
| **Planning aid — not a replacement for licensed engineers** | Layout, egress, rigging, acoustic and electrical checks are preliminary screening. Confirm final plans with the venue and licensed engineers. |
| **Listing disclaimer** | Listing details are shared by venues and production partners. Confirm availability, pricing, documents and terms directly with the venue or partner before paying any advance. |

---

## Slide 1 — Cover

**Template role:** Cover and title slide
**Suggested time:** 0:15

### On slide

- **Create AI Agents Championship · Dubai 2027** · Grand Finale 6 May 2027
- **Eventalogy**
- **From event brief to approved plan.**
- Deterministic event planning, 2D/3D layouts and milestone payments for high-stakes events.
- Chips: `Live product` · `Demo Sandbox (Sample Data)` · `Pilot/model pricing only`
- Footer: Competition pitch deck · 31 Dec 2026 · eventalogy.com · Submission deadline 4 Jan 2027

### Say

> Hi. I'm from Eventalogy. We turn an event brief into an approved, engineered plan with scheduled payments. Our AI agent is called Stud. Today I'll show what's live, what's planned, and where we still need pilot partners.

### Source / notes

- Event/date facts: template PDF pp. 2, 13–14 (`Create AI Agents Championship`, Grand Finale 6 May 2027 in Dubai; submission closes 4 Jan 2027).
- Brand: `D:\Projects\Eventology-Website\public\eventalogy-logo.png` and `public\brand-deck\01-logos\full-lockups\logo-full-champagne-gold-for-dark.png` (embedded).
- Product preview image: `public/studio-preview/3d-aerial.png` and `2d-host-planner.png` (website checkout), labelled as a product preview.

---

## Slide 2 — Problem

**Template role:** Problem & solution (problem half)

### On slide

**High-stakes events break between the brief, the drawing and the money.**

| Fault line | What breaks today | Who feels it |
|---|---|---|
| **Fragmented brief** | Venue, AV, decor, catering and power quotes sit in separate threads and spreadsheets. Like-for-like comparison is manual. | Hosts, corporate event teams, venue sales and production vendors. |
| **Late layout checks** | Egress width, stage clearance and power load are checked after commitments. Final sign-off still needs the venue and licensed engineers. | Venue managers, production leads, licensed engineers and guests. |
| **Manual money & release** | Advances, production tranches and completion balances are tracked by hand. Release depends on trust, not a recorded gate. | Hosts, finance teams and vendors waiting on settlement. |

**What exists today:** spreadsheets + WhatsApp · listing marketplaces · generic AI chatbots · traditional agencies. Each solves a slice. None ties brief → checked layout → itemised quote → human approval → scheduled payments.

*Evidence note: no verified third-party market-size statistics or customer survey data are cited in this deck.*

### Say

> High-stakes events break between the brief, the drawing and the money. Quotes live in separate threads. Exit widths, power and stage clearance get checked late. Advances and balances are tracked by hand. Today, spreadsheets, listing sites, generic chatbots and agencies each solve one slice. None connects the whole chain.

### Source / notes

- Audit gaps and workflow evidence: `docs/STUD_20_AGENT_AUDIT_2026-12-31.md` §§1–3.
- Safety wording: `D:\Projects\Eventology-Website\src\components\competition\disclosures.ts` (`SAFETY_DISCLAIMER`).
- Deliberately no invented TAM/SAM/SOM, survey percentages or customer quotes.

---

## Slide 3 — Solution

**Template role:** Slide 1 — Business concept & AI agent solution

### On slide

**Stud plans. Studio draws. Milestones release only after people approve.**

1. **Tell Stud** — 5-step guided planner: event type/title, guests/layout, room dimensions, outline (rectangle, L-shape or dot-to-dot multi-space) and venue photos. Optional "Help me plan" chat fills the same brief — not a second Studio.
2. **Plan with tools** — 15-node LangGraph orchestrator routes intake, planning and parallel specialist search (`Send[]`), then availability, budget, engineering verification, technical review, logistics, space planner and communication.
3. **Approve, then book** — Real LangGraph `interrupt()` for human approval; second interrupt for engineering safety holds. Booking is hard-blocked until `approvalStatus === "approved"`. Four Razorpay payment models follow.

**Live surfaces:** eventalogy.com/studio/3d · eventalogy.com/app · eventalogy.com/competition (Demo Sandbox — sample data only).

**Role split:** AI orchestrates and explains · deterministic services compute geometry, engineering screening, pricing and schedules · people approve before vendor release or any advance.

### Say

> Eventalogy connects it. Stud takes a five-step brief, routes fifteen working nodes, and uses deterministic tools for layout, egress, budget and logistics. Studio turns the same plan into 2D, 3D and engineering sheets. Nothing goes to vendors or a payment until a person approves.

### Source / notes

- 5-step planner, custom outlines, engineering sheets: `archive/docs/architecture_specifications/3D_EVENT_STUDIO_PHASE5_AI_PLAN.md` (Phases 5A–5D, live 30–31 Dec 2026).
- 15 nodes, two interrupts and booking block: `docs/STUD_20_AGENT_AUDIT_2026-12-31.md` §§1–2, 5; `eventology_backend/src/graph/index.ts`.
- Links checked live 31 Dec 2026: `/competition` returns 200 with "Demo Sandbox" and "32,292"; `/studio/3d` resolves to the live Studio host; `/app` returns 200.

---

## Slide 4 — Live product demo

**Template role:** Slide 4 — How your AI agent works / prototype demo (includes embedded 2-minute Demo Video)

### On slide

**Five answers in. An approvable event plan out.**

- **Product preview:** 2D Space Planner and 3D Event Studio (real site assets, labelled "product preview").
- **Demo path:** 5-step brief → Stud routes the 15-node graph → budget + engineering screening → human approval/technical hold → 2D/3D + drawings (A-101/A-201/A-202/A-301; SVG/PDF/DXF/GLB) → production checkout (4 models, default 30-50-20).
- **Try it:**
  - `eventalogy.com/competition` — no login; **Demo Sandbox (Sample Data)** + **Test mode** 25/50/25 curve. No real money moves.
  - `eventalogy.com/studio/3d` — live 3D/2D Event Studio.
  - `eventalogy.com/app` — live planning app.
- **Disclosure:** Demo Sandbox uses curated sample data; live product uses production data and accounts. Judge test access for live accounts goes through the official portal — no passwords are printed in this deck.
- **Known limit:** full live QA runs can take ~80–120s.
- **OPEN ITEM for submission:** embed the 2-minute demo video here before 4 Jan 2027 (not yet recorded; do not claim it is embedded).

### Say

> Play the two-minute demo. [After the video] That run used sample data in the sandbox and clearly labelled test mode. Live links are on the slide.

### Source / notes

- Template requirement: demo video max 2 min, embedded on Slide 4 and played in the 6-minute pitch video (template PDF pp. 10, 18–19).
- Demo sandbox disclosures: `D:\Projects\Eventology-Website\src\app\competition\page.tsx` and `components/competition/*`.
- Latency limitation: `CompetitionFaq.tsx` and `competition/page.tsx` (`~80–120s`).
- Live 3D Studio checks: Phase 5 plan (desktop + 390px mobile, 0 console errors in recorded QA).

---

## Slide 5 — AI / agent architecture (honest)

**Template role:** Slide 5 — Technical architecture & safety

### On slide

**Today: one 15-node LangGraph. Planned: a tier-gated 20-agent roster.**

- **Compiled runtime — 15 nodes (orchestrator + 14):** `orchestrator`, `event_intake`, `event_planning`, `venue`, `vendor`, `service`, `availability`, `budget`, `engineering_verification`, `technical_review`, `logistics`, `approval`, `booking`, `communication`, `space_planner`.
- **Parallelism — limited:** `Send[]` fan-out only for `venue` + `vendor` + `service`. Everything else is hub-and-spoke through the orchestrator.
- **Human oversight:** approval interrupt + admin plan-approval gate; technical review interrupt for engineering holds; booking blocked without approval.
- **Trigger → decide → tools → pause → act:** 5-step brief/chat/photos trigger; orchestrator sets next node (`Send[]` only for specialist search); Firestore catalog, pricing, spatial/engineering, logistics and Razorpay tools; technical/approval `interrupt()` pauses; RFQs or checkout only after approval.
- **AI tools & data:** Firestore `user-data` catalog; deterministic spatial/engineering/pricing services; OpenRouter for Studio vision brief, planning helper and custom components (backend-only key, strict JSON, small token caps, 10 AI calls/day default quota, IP AI rate limiter 30 per 15 min); generated GLBs stay in the user's private Custom library; Studio brief owner/admin only; Razorpay orders, signature verification and webhooks. No "fully secure" claim; checks are planning aids, not licensed engineering sign-off.
- **Planned — not in code:**
  - Budget-tier gating: Tier 1 `<₹2L` = 9 active; Tier 2 `₹2L–₹5L` = 14 active; Tier 3 `₹5L+` = 19 active. Exact allow-list is not in the repo.
  - 80/20 margin guardian (today `80_20` is a customer payment model, not a margin split).
  - 24-hour vendor verification + deny-and-swap.
- **4 of the 20 named roles have no implementation:** invoicing/PO, legal/permits, Blender/spatial DCC, hospitality/guest/artist.

### Say

> Architecture, honestly: today it's one 15-node LangGraph. Only venue, vendor and service search run in parallel. Human approval and technical review are real interrupts; booking is blocked until approved. Planned, not built: tier gating from nine to nineteen active agents, the 80/20 margin guardian, and four named agent roles still missing.

### Source / notes

- `docs/STUD_20_AGENT_AUDIT_2026-12-31.md` §§1–2 (15-node verdict, partial `Send[]`, missing tier gating/margin guardian, per-agent status table).
- `eventology_backend/src/graph/index.ts` (node registrations and edges).
- Phase 5 plan §Phase 5A (OpenRouter, strict JSON, 10 AI calls/day default quota).
- Safety wording: planning aid — not a replacement for licensed engineers. No claim of "fully secure" or "autonomous".

---

## Slide 6 — Data moat & market

**Template role:** Slide 3 — Target customers, persona & market opportunity (with honest data caveats)

### On slide

**Inventory across 212 cities — valuable only if we enrich it.**

| Metric | Count |
|---|---:|
| Active venues | **32,292** |
| Active production partners | **9,257** |
| Cities | **212** |
| Active locations | **238** |

- Verified **31 Dec 2026** from production Firestore `user-data` (competition disclosures).
- **8 launch regions:** CG, MP, OD, MH, UK, DEL-NCR, TG, GJ.
- **Launch-region split (28 Dec 2026 snapshot, before 31 Dec headline refresh):** DEL-NCR 10,398 venues / 2,734 partners · MH 10,371 / 3,577 · TG 3,114 / 1,110 · GJ 2,874 / 889 · MP 1,557 / 576 · UK 1,518 / 101 · OD 699 / 136 · CG 510 / 133.
- **What these numbers are:** production catalog listing records — **not** active users, revenue, bookings or verified availability.
- **Honest quality gap:** generated snapshot of 28 Dec 2026 (`DATABASE_STATE.md`) classified 232 venue profiles and 189 partner profiles as complete; most records are partial. Enrichment is a roadmap item.
- **Planned moat steps:** (1) enrich high-intent profiles with technical, pricing, capacity and contact data; (2) verify before any advance; (3) capture booked outcomes (approvals, change orders, milestones, closeouts).
- **Listing disclaimer:** confirm availability, pricing, documents and terms directly with the venue or partner before paying any advance.
- **Market sizing:** TAM/SAM/SOM are not fabricated here. No verified top-down market data is in the repo; the pilot will build bottom-up from launch regions and starter plans.

### Say

> Our data moat is a production catalog across 212 cities: about 32,000 active venues and 9,257 active production partners. These are listing records, not users or revenue. Most profiles are still partial, so enrichment is our next moat milestone.

### Source / notes

- Current counts verified 31 Dec 2026: `D:\Projects\Eventology-Website\src\components\competition\disclosures.ts` (`PRODUCTION_CATALOG`) and `competition/page.tsx`.
- `DATABASE_STATE.md` is an older generated snapshot (2026-12-28T09:04:32Z) showing 31,041 active venues, 9,256 active vendors, 238 active locations, 232 complete venues, 189 complete vendors; it is used here only for the completeness caveat, not for headline counts.
- Launch regions: `AGENTS.md` / `DATABASE_GUIDE.md` (active scope: CG, MP, OD, MH, UK, DEL-NCR, TG, GJ).

---

## Slide 7 — Business model

**Template role:** Slide 9 — Revenue model & profitability (honest, no invented traction)

### On slide

**Pilot/model pricing only. Zero traction claimed.**

**Traction truth:** $0 revenue claimed · 0 active users claimed · no customer testimonials claimed · catalog counts are listings, not users.

| Who | What they get | Price signal today | Status |
|---|---|---|---|
| **Hosts & corporate/event teams** | Guided planning, 2D/3D Studio, itemised quotes, milestone checkout | Starter plans: Essential from **₹49,000**; Celebration from **₹1,49,000**; Corporate from **₹2,25,000** | Published starter plans; not transaction evidence |
| **Venues & production partners** | Structured briefs/RFQs, catalog profile, milestone settlement ledger | Platform fee via admin-supplied `platformFeeBps` — **no default fee rate set** | Mechanism built; commercial policy **Planned** |
| **AI cost per plan** | Model + tool usage | **$0.015–$0.15/plan** modelled estimate | Cost estimate only — not a price, not revenue |

- **What would change this slide:** pilot invoices and collected revenue; signed pilot partners + repeat bookings; measured AI + human cost per completed plan; an agreed written fee policy.
- **Model to validate in pilot:** platform fee on completed bookings; fee rate, conversion and repeat behaviour are not yet set or proven.
- **UAE pricing:** not set. UAE payment service provider (PSP) and localization are planned post-pilot.
- **Pilot economics — what we will measure, not assume:** published starter plans are price signals only; cost to serve = modelled AI cost + hosting + human approval time + support; unit test = collected platform fee − measured delivery cost (not yet measured).

### Say

> Commercials are pilot and model pricing only. Zero revenue claimed, zero active users, no testimonials. Starter plans are published from forty-nine thousand, one forty-nine thousand and two twenty-five thousand rupees. AI cost is modelled at one-and-a-half to fifteen cents per plan; that's a cost estimate, not a price or revenue.

### Source / notes

- Zero-traction wording and model pricing range: `disclosures.ts`; `competition/page.tsx` zero fake traction section.
- Starter plans: `D:\Projects\Eventology-Website\src\data\catalog.ts` (`PACKAGES_CATALOG`); `eventology_backend/src/services/official_packages.ts` (server-side definitions and budget-tier mapping; commit `503e661`).
- Fee mechanism: audit §1/§3 (`settlement_service.ts` requires explicit `platformFeeBps`; no default; no 80/20 margin guardian). No fee rate is asserted.
- No revenue, customer names, testimonials, funding or signed pilots are claimed.

---

## Slide 8 — Payments & models

**Template role:** Part of Slide 9 — Revenue model (payment mechanics)

### On slide

**Four payment models. One default. The demo curve is test mode only.**

| Model | Schedule | Notes |
|---|---|---|
| **30-50-20 (default)** | 30% at booking · 50% before production · 20% on completion | Worked example on ₹50L: **₹15L / ₹25L / ₹10L** (verified by audit test) |
| **80-20** | 80% at booking · 20% on completion | Customer payment model — not a margin split |
| **50-50** | 50% at booking · 50% on completion | — |
| **100% at once** | 100% at checkout | One verified Razorpay payment |

- **Production checkout:** Razorpay order + signature verification + webhook + partial→paid milestone sync; amounts computed server-side. Starter plans: **Essential** from ₹49,000 (50–120 guests), **Celebration** from ₹1,49,000 (150–350 guests), **Corporate** from ₹2,25,000 (100–400 guests). Budget-tier mapping in plan definitions: Essential `<₹2L`, Celebration `₹2L–₹5L`, Corporate `₹5L+`; runtime graph tier gating is still **Planned**.
- **Not real escrow today:** "escrow" is an internal milestone ledger. Live payouts are blocked as `payout_not_configured` until RazorpayX credentials are configured. The 50% tranche is not date-gated; no contract/e-sign; no regulated nodal/escrow account. Label it honestly in the pilot.
- **Before calling it escrow — planned:** date-gate the 50% tranche before load-in · add contract/e-sign acceptance · configure RazorpayX/nodal payout accounts · reconcile live payouts and refunds.
- **Demo Sandbox · Test mode:** the `/competition#demo` curve shows a **25/50/25** sample flow in **test mode** — no checkout, no capture, no real money moves. It is not the production default.
- **Checkout promises / limits:** (1) show the model and every tranche before Razorpay opens; (2) compute tranche amounts server-side with order + signature + webhook sync; (3) never overclaim escrow — call it a milestone ledger until the planned items are live.
- **Before any advance:** confirm availability, pricing, documents and terms directly with the venue or partner.

### Say

> Production checkout supports four models, default thirty-fifty-twenty: fifteen, twenty-five and ten lakh on a fifty-lakh booking. Razorpay order, signature and webhook are tested. It is not regulated escrow: payouts are ledger-only until RazorpayX is configured, and the fifty percent tranche isn't date-gated. The demo's twenty-five-fifty-twenty curve is test mode only.

### Source / notes

- `eventology_backend/src/services/payment_models.ts`; audit §3 (worked example, default 30-50-20, tested Razorpay flow, ledger-only escrow, `payout_not_configured`, no date gate, no e-sign).
- `CompetitionEscrowDemo.tsx` and `competition/page.tsx` (25/50/25 test-mode curve; no real money moves).
- `official_packages.ts` and `catalog.ts` for starter plans and budget-tier mapping.

---

## Slide 9 — Evidence & performance

**Template role:** Slides 6–7 — Performance metrics & user validation (honest evidence)

### On slide

**Built and tested in the open — including what still fails.**

| Check (31 Dec 2026 audit, base `7779085`) | Result | Context |
|---|---|---|
| New audit test (`stud_20_agent_audit.test.ts`) | **5/5 passed** | Locks 15 nodes, 30-50-20 split, tranche order, booking block |
| Core backend targeted suite (8 suites) | **121/121 passed** | Not the full suite |
| Targeted Flutter tests (4 files) | **22/22 passed** | 5-step planner, checkout, plan approval, design collaboration |
| Full backend run (2 emulator suites excluded) | **78/84 suites passed · 816/827 tests passed** | **6 suites / 11 tests fail** — pre-existing at base; documented, not hidden |
| Studio Phase 5D recorded checks | **79 targeted tests passed** (8 suites) | SVG/PDF/DXF/GLB exports verified live; 0 console errors in recorded QA |
| Live QA latency | **~80–120s** full run | Known limitation; improvement planned |

- **Failure we own:** six pre-existing failing suites (budget validation expectations, mock/route setup, live-LLM guard) remain open; audit added a guard test and a prioritised fix list instead of claiming a green build.
- **Validation truth:** no customer interviews, pilot sign-ups, willingness-to-pay data or testimonials are claimed in this deck or repo. Pilot validation is the ask on slide 13.
- **How to read this:** pass counts come from the 31 Dec 2026 audit run; Phase 5D checks are recorded QA from the Phase 5 plan; no accuracy rate, benchmark or customer outcome is claimed. This deck did not rerun the full test suite.

### Say

> Evidence: core and targeted tests pass: 121 backend, 22 Flutter, five audit checks. The full backend run is not green: 816 of 827 tests passed; six suites fail for pre-existing reasons. We documented them and added a guard test rather than hiding them. Full live QA takes around eighty to a hundred and twenty seconds.

### Source / notes

- `docs/STUD_20_AGENT_AUDIT_2026-12-31.md` §4 (results and failing suites).
- `archive/docs/architecture_specifications/3D_EVENT_STUDIO_PHASE5_AI_PLAN.md` Phase 5D (79 targeted tests, live exports/QA).
- No "95% accuracy" or invented benchmark; no user-validation claims.

---

## Slide 10 — Competition & advantage

**Template role:** Slide 8 — Unique value & competitive landscape

### On slide

**Not another chatbot: the workflow and the checkout are the product.**

| Alternative | Strength | Gap Eventalogy targets |
|---|---|---|
| **Spreadsheets + WhatsApp** | Flexible, familiar, cheap | Fragmented versions; no spatial checks; manual payment milestones |
| **Listing marketplaces** | Venue/vendor discovery and reach | Discovery is not an end-to-end plan, engineering review or milestone checkout |
| **Generic AI chatbots** | Fast text and ideation | No production catalog, deterministic spatial/engineering tools or payment rails |
| **Traditional agencies** | High-touch event execution | Cost and scale; not self-serve software; project knowledge is not reusable catalog data |

- **Eventalogy today:** 5-step planner + live 3D Studio; 15-node LangGraph; deterministic checks; human approval holds; 4 payment models; production catalog across 212 cities.
- **Defensibility over time:** enriched catalog + layout/engineering workflow + approval/payment records. The LLM is replaceable; the workflow and data are harder to copy.
- **Moat status — honest:** catalog is large but mostly partial; payment policy is unfinished; 4 named agents and tier gating are planned. The advantage is emerging, not complete.
- **What makes the moat durable — planned proof:** (1) enriched catalog with technical/pricing/contact data; (2) paid pilot bookings proving conversion, take rate, repeat and cost per plan; (3) outcome data loop from approvals, change orders, closeouts, partner scoring.

### Say

> Against spreadsheets, marketplaces, generic chatbots and agencies, our difference isn't the model. It's the connected workflow: catalog, plan, deterministic checks, drawings, approvals and milestone checkout. The LLM can be swapped; that workflow and the catalog are harder to copy.

### Source / notes

- Comparisons are by solution category, not named competitors; no unverified competitor claims.
- Eventalogy capabilities as cited on slides 3, 5, 6, 8.
- Honest gap statement from audit §1, §2, §5.

---

## Slide 11 — Go-to-market

**Template role:** Slide 10 — Go-to-market plan

### On slide

**India pilot first. UAE localization and PSP after the pilot.**

- **Beachhead:** India, in 8 launch regions (CG, MP, OD, MH, UK, DEL-NCR, TG, GJ), starting from the Raipur/NIT Raipur base and event-operations network.
- **Users vs payers:** hosts, corporate/campus event teams and venues/production partners use it; hosts/corporates pay for confirmed event scope and partners are onboarded through RFQ/verification/KYC flows.
- **Channels:**
  1. Direct supply onboarding: venues and production partners in launch regions (KYC tiers, manifests, RFQ briefs already built).
  2. Direct demand: corporate/campus event teams and planners; team's on-ground event network (past work, not product customers).
  3. Product-led proof: live Studio + competition walkthrough; publish plan quality and honest limitations.
  4. UAE entry post-pilot: local venue/operator design partners; PSP integration and localization first.
- **Pilot plan (Planned, target not claim):** recruit 3–5 paid pilot design partners in India; set fee policy; run one event per partner; measure activation, completed planning runs, time-to-plan, checkout completion, repeat and latency. Proof loop: publish actual run time, completion, issues and fixes — no cherry-picked outcomes.
- **Pilot shape (planned):** scope one event + simple pilot agreement → agree fee, success measures, data access and exit terms → run brief → approvals → drawings → milestone checkout → review latency, cost and issues; publish measured results only.
- **Where the catalog is deepest today (28 Dec 2026 snapshot):** DEL-NCR 10,398 venues · MH 10,371 · TG 3,114 · GJ 2,874 — a starting point for supply focus, not a claimed customer list.
- **UAE:** payment service provider (PSP) and localization are planned post-pilot; no launch date or revenue target is claimed.

### Say

> Go-to-market: India first, in eight launch regions. Submit by fourth January, harden the three P0 gaps, then recruit three to five paid pilot design partners. UAE payment provider and localization come after the pilot; no date or revenue is claimed for that.

### Source / notes

- Launch regions and KYC tiers: `README.md`, `AGENTS.md`, `DATABASE_GUIDE.md`.
- Team base and past work: `D:\Projects\Eventology-Website\src\app\about\page.tsx` and `team\page.tsx` (clearly labelled as past operations work, not Eventalogy users).
- UAE post-pilot limit: `competition/page.tsx` (LIMITATIONS item 4).
- Targets are labelled planned/target, not achieved.

---

## Slide 12 — Roadmap / Built vs Planned

**Template role:** Slide 11 — Roadmap / key milestones

### On slide

**Built vs Planned: dated, specific, no hand-waving.**

| Built & live (as of 31 Dec 2026) | Planned / not done |
|---|---|
| 5-step guided planner + OpenRouter vision brief + planning helper chat (Phase 5A, live 30 Dec 2026) | Tier-gated 20-agent roster (9/14/19 active) + allow-list; 80/20 margin guardian + default fee policy |
| Custom component chat + private library (Phase 5B, live 30 Dec 2026) | 24h vendor verification + deny-and-swap; preferred-vendor enforcement |
| Dot-to-dot multi-space outlines, indoor/outdoor (Phase 5C, live 31 Dec 2026) | Date-aware tranches, contract/e-sign, regulated escrow/nodal & RazorpayX payouts |
| Engineering sheets + 8 CC0 assets + SVG/PDF/DXF/GLB exports (Phase 5D, live 31 Dec 2026) | Missing agents: invoicing/PO, legal/permits, Blender/spatial DCC, hospitality/guest/artist; shared group chat; weather + lighting depth |
| 15-node LangGraph; parallel venue/vendor/service fan-out; approval + technical holds | Catalog enrichment (most profiles partial) + duplicate category label cleanup |
| 4 Razorpay payment models (default 30-50-20); 3 official starter plans; production catalog | Live QA latency ~80–120s; 6 pre-existing failing test suites; UAE PSP + localization post-pilot |

**Milestones:** 4 Jan 2027 submission deadline → end Jan 2027 semi-finalists announced → Mar 2027 semi-finals → 6 May 2027 Grand Finale, Dubai. Post-pilot UAE work has no committed date.

### Say

> What's built is dated and live: the five-step planner, 3D Studio, output exports, 15-node graph and four payment models. What's planned is equally clear: tier gating, margin policy, stronger escrow, missing agents, catalog enrichment and latency.

### Source / notes

- Phase dates and recorded checks: `archive/docs/architecture_specifications/3D_EVENT_STUDIO_PHASE5_AI_PLAN.md`.
- Planned items: `docs/STUD_20_AGENT_AUDIT_2026-12-31.md` §5 P0/P1/P2 + §4.1 failing suites.
- Competition dates: template PDF p. 2.
- Do not convert planned items to past tense in the live pitch.

---

## Slide 13 — Team & ask

**Template role:** Slide 12 — Founders' story & key team members

### On slide

**Small team at NIT Raipur. Clear ask: pilot partners.**

- **Who builds it:** small team at NIT Raipur, combining product engineering and event operations (site `team` page).
  - **Product & engineering:** planning studio, apps, vendor dashboards, payment tracking, layout tools; owns AI/product delivery.
  - **Partnerships:** venues and production partners across India; supply quality and onboarding.
  - **Customer help desk:** WhatsApp/email support; owns customer learning.
- **Why us:** team's past on-ground work in India — CCPL & CSCS, Raipur Comedy Festival, E-Summit NIT Raipur & Chhattisgarh Startup Summit 2025, ISIE Formula Imperial & Indian Karting Race 2025, AI Impact Summit 2026 (Bharat & AIIMS Raipur programmes), weddings/sangeets. These are **past team operations work, not Eventalogy customers or revenue**.
- **Gaps we are honest about:** no customer validation yet; no named individual bios/photos in repo (not invented); need licensed engineering reviewers for final layouts and UAE payment/localization partners.
- **Advisors & partners needed next:** licensed structural/fire engineer for final-layout oversight · UAE payment service provider (PSP) and localization partner · independent security reviewer for the paid pilot.
- **Pilot shape — planned, not started:** Scope (one paid event; simple agreement; success measures up front) → Run (brief → Stud plan → human approvals → drawings → milestone checkout) → Review (publish measured latency, cost, issues and fixes — real pilot data only).
- **Ask:**
  1. 3–5 paid pilot design partners in India (venues and corporate/wedding planners) — target, not signed.
  2. Warm introductions to UAE venue/event operators and licensed engineering reviewers.
  3. Pilot capital to scope UAE PSP/localization and an independent security review; **no funding amount is set or claimed in this deck**.
- **Contact:** plan@eventalogy.com · contact@eventalogy.com · WhatsApp +91 80000 93812 · Raipur, Chhattisgarh, India.

### Say

> We're a small product and event-operations team at NIT Raipur, with real on-ground event work behind us. Our ask: three to five paid pilot partners in India, warm introductions to UAE venue operators, and licensed engineering reviewers. No funding amount is set here.

### Source / notes

- Team roles and Raipur base: `D:\Projects\Eventology-Website\src\app\team\page.tsx`; past work: `about\page.tsx`.
- Contact: `team\page.tsx`, `contact\page.tsx`, `legacySiteData.ts`.
- Deliberately no invented founder names, headshots, employee count, funding amount or customer logos.

---

## Slide 14 — Closing / contact

**Template role:** Thank you slide — call to action & next steps

### On slide

**Plan it. Draw it. Approve it. Pay on milestones.**

- **Next step:** scope a paid India pilot with Eventalogy — 3–5 design partners.
- **Contact:** plan@eventalogy.com · contact@eventalogy.com · WhatsApp +91 80000 93812
- **Web:** eventalogy.com · Raipur, Chhattisgarh, India
- **Try it:** eventalogy.com/studio/3d (live 3D Studio) · eventalogy.com/app (live planning app) · eventalogy.com/competition (Demo Sandbox — sample data only)
- **Submission:** deadline 4 Jan 2027 · Grand Finale 6 May 2027, Dubai. Open item: embed the 2-min demo video on slide 4 and submit the 6-minute pitch video via the official portal.
- **Disclosures:** Demo Sandbox (Sample Data) · Test-mode payments only; 25/50/25 demo curve, no real money moves · Planning aid — not a replacement for licensed engineers · Human approval/safety hold required before vendor release or any advance · $0 revenue claimed, 0 active users claimed, no testimonials · Pilot/model pricing only; $0.015–$0.15/plan is a modelled AI-cost estimate, not revenue or a live customer price · Listing details shared by venues/partners — confirm directly before any advance.

### Say

> Eventalogy: plan it, draw it, approve it, pay on milestones. Try the live links, read the disclosures, and let's scope a pilot. Thank you.

### Source / notes

- All disclosures from `disclosures.ts`, `competition/page.tsx`, `CompetitionFaq.tsx`.
- No demo account credentials or passwords anywhere in the deck.

---

## Template mapping and differences (from the 35-page template PDF)

The supplied PDF is a **35-page submission guide**, not a 14-slide visual template. It defines **12 content slides + cover + closing** (p. 13) and judging weights (p. 3): Real Value & Problem Validation 20%, Technical Execution & Reliability 20%, Trust, Safety & Human Oversight 15%, Innovation & Defensibility 15%, Business Viability & Scalability 20%, Pitch & Communication 10%.

| This deck | Template equivalent | Difference / note |
|---:|---|---|
| 1 | Cover | Same role; Eventalogy brand replaces template purple. |
| 2 | Slides 1–2 Problem | Problem only; solution moved to slide 3. |
| 3 | Slide 1 Business concept & agent | Solution / agent concept. |
| 4 | Slide 4 Prototype demo | Same role; **2-minute demo video is an open item**, represented by a visible slot. Live links + sandbox disclosure included. |
| 5 | Slide 5 Architecture & safety | Same role; explicitly separates 15-node runtime from planned 20-agent tiering. |
| 6 | Slide 3 Customers & market | Data moat + market; **no TAM/SAM/SOM fabricated**; quality caveat included. |
| 7 | Slide 9 Revenue model | Pilot/model pricing only; **no revenue projections** because none are validated. |
| 8 | Slide 9 Revenue model (part 2) | Payment models + demo-vs-production truth. |
| 9 | Slides 6–7 Performance & user validation | Real test results and failures; **zero user-validation data claimed**. |
| 10 | Slide 8 Differentiation & competition | Category comparison (not named competitors). |
| 11 | Slide 10 Go-to-market | Added because template requires GTM; India-first, UAE post-pilot. |
| 12 | Slide 11 Roadmap & milestones | Built vs Planned + competition dates. |
| 13 | Slide 12 Founders' story & team | Roles, past work, gaps and ask; **no invented individual bios/photos or funding amount**. |
| 14 | Closing | Same role; consolidated disclosures + contact. |

**Open items before portal submission (not hidden):**

1. Record and embed the **2-minute demo video** on slide 4 (template pp. 10, 18–19). Keep the real agent visible, label sample data/sped-up waits, and play it inside the 6-minute pitch video.
2. Record the **6-minute pitch video** (2-minute demo + ~4-minute deck), face visible throughout; submit as an unlisted YouTube/Vimeo/Canva link.
3. Put judge **test access / credentials** in the official portal (never in this deck). Keep test access active until the end of the Championship.
4. Final GUI text on slide 4 says "Open item" for the demo-video slot; remove that label only when the video is actually embedded.

## Source register (all checked 31 Dec 2026)

- `README.md` — platform overview, four payment models, KYC tiers, stack.
- `REPO_ORGANIZATION.md` — deployment map, repo/worktree truth, public contact rules.
- `DATABASE_STATE.md` — generated 28 Dec 2026 snapshot (older counts/completeness caveat only).
- `docs/STUD_20_AGENT_AUDIT_2026-12-31.md` — 15-node runtime, 20-role status, missing tiering/guardian/verification, payments truth, test results, fix list.
- `eventology_backend/src/graph/index.ts` — compiled 15 nodes, conditional edges, `Send[]`.
- `eventology_backend/src/services/payment_models.ts` — 4 models, default `30_50_20`, legacy 25/50/25.
- `eventology_backend/src/services/official_packages.ts` and `src/data/catalog.ts` (website) — Essential / Celebration / Corporate starter plans and prices.
- `archive/docs/architecture_specifications/3D_EVENT_STUDIO_PHASE5_AI_PLAN.md` — Phase 5A–5D live dates, OpenRouter details, quotas, 79 tests, exports.
- `archive/docs/architecture_specifications/3D_EVENT_STUDIO_PHASE4_PLAN.md` — Phase 4 live milestones.
- `D:\Projects\Eventology-Website\src\app\competition\page.tsx` and `src\components\competition\*` — competition disclosures, catalog numbers, zero-traction statement, limitations, demo flow, FAQ.
- `D:\Projects\Eventology-Website\src\app\team\page.tsx`, `about\page.tsx`, `contact\page.tsx`, `src\data\legacySiteData.ts` — team roles, Raipur base, past work, public contact.
- `D:\Projects\Eventology-Website\public\eventalogy-logo.png`, `public\brand-deck\01-logos\full-lockups\logo-full-champagne-gold-for-dark.png`, `public\studio-preview\*.png` — embedded brand/product preview assets.
- `C:\Users\Admin\Downloads\AI AGENTS  PITCH DECK TEMPLATE 2026-6.pdf` — 35-page guide, 14-slide structure, judging weights, dates, demo video rules, Agent Card prompts.
- Live link checks (31 Dec 2026): `eventalogy.com/competition` 200 (contains "Demo Sandbox" and "32,292"); `eventalogy.com/studio/3d` 200 resolving to `studio.eventalogy.com`; `eventalogy.com/app` 200.
