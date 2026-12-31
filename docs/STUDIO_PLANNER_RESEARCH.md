# Studio planner research — floor-plan & event layout conventions

Research notes used to expand the Studio 2D/3D library, planner templates, validation
clearances and floor-plan canvas. **These are planning defaults, not code compliance.**
Always confirm actual rules with the venue, fire authority and local administration.

## 1. Room setup & seating conventions

| Topic | Convention used | Where it lives |
| --- | --- | --- |
| Banquet tables (round, 1.5–1.8 m) | 1.4–1.8 m edge-to-edge minimum between tables (we warn below 1.4 m); 15–18 sq ft / guest including circulation; 72 in table seats 8–10 | `validation.ts` (`TABLE_SPACING`), `presets.ts` |
| Theatre rows | 30 in (0.76 m) back-to-back rows; 1.2 m stage-front clearance; max 16 chairs per row with 1.2 m aisles each side; rows > 200 chairs linked | `validation.ts` (`STAGE_FRONT_CLEARANCE`), templates |
| Classroom | ~1 m between rows; 1.2 m side aisles; 1.2 m stage-front clearance | templates |
| Cocktail / standing | 5–8 sq ft (0.5–0.75 m²) per guest; highboys with clear circulation lanes | `chatBrief.ts` dimension estimator |
| Main / service aisles | 1.2 m minimum aisle; 1.5 m main aisle; ≥ 0.9 m accessible route floor; 44 in (1.12 m) where occupant load > 50, 36 in (0.9 m) where ≤ 50; 36 in ADA route with 60 in turning space; 44 in service lane for trays/carts | `CLEARANCE` in `validation.ts` |
| Chair zones in aisles | ~19 in (0.48 m) behind each seated guest; edge-to-edge table gap = 2 chair zones + clear lane (~1.9 m / 2.1 m / 2.5 m) | `CLEARANCE.tableSpacingM` (planning simplification) |
| Dance floor | 2–3 sq ft per expected dancer (est. 30–40% of guests); 6 ft (1.8 m) clearance per Montréal venue rules; practical furniture buffer ~1 m on all sides | `DANCE_FLOOR_BUFFER` (1.0 m warning) |
| Buffet queue | ~6–8 ft (1.8–2.4 m) clear in front of buffet; 4–5 ft around tables near buffet; place plates at line start; keep queues off exits/aisles | `BUFFET_QUEUE_CLEARANCE` (2.4 m depth, 0.6 m side) |
| Bars | ~1 bar per 75–100 guests; ~3 ft standing depth in front, clear staff path behind | templates |
| Stage front | ≥ 1.2 m between stage/platform and first row (tables or chairs); stage ramps/steps allowed in front | `STAGE_FRONT_CLEARANCE` (exempts ramps/walkways) |
| SFX / cold sparks | Keep 3 m safety buffer from guests, seating and exits; confirm venue permissions | `SFX_BUFFER` (3 m) |

## 2. Fixed elements, exits and circulation

- Mark fixed elements first: guest entrance, emergency exits, kitchen/service doors, columns,
  restrooms, built-in bars/stages, level changes.
- Exit clearance zones and exit approach paths must stay completely unobstructed; exit widths and
  swing clearances should be shown on the plan.
- Aisles should lead directly to an exit or to another aisle that leads to an exit. Main aisles
  from entrance to stage/dance floor; service routes from kitchen/service door kept separate from
  guest flows.
- Typical round-table groups: no more than 6 tables in one direction before a cross aisle
  (Montréal rules); central aisle 4.5 m for food functions / 2.4 m for meetings; perimeter aisle
  ≥ 1.2 m.
- Tests before sign-off: seat → restroom without crossing dance floor; accessible step-free route
  to dance floor/bar/head table/restrooms; buffet line clear of DJ/booth/main aisle; every table
  has sightline to stage/head table.

## 3. Open ground, tents and temporary site (VL-01 scope)

- Tent footprints: German hangar/frame tent (e.g. 10 × 20 m clear-span), pagoda tents (5 × 5 m),
  shamiana (6 × 6 m) — planning-only parametric sizes.
- Tent separation: 15 ft (≈ 4.6 m) between tents up to 15,000 sq ft and from permanent structures;
  generators and other internal-combustion power sources separated **≥ 20 ft (≈ 6.1 m)** from
  temporary membrane structures/tents and protected from contact; guy wires/ropes must not cross
  egress routes below 7 ft.
- No tents/generators in fire lanes, no-build zones or pyrotechnic fallout zones.
- Portable toilets at the perimeter (single ≈ 1.2 × 1.2 m; accessible ≈ 2 × 2 m), with clear
  approach routes and lighting.
- Generators (≈ 3 × 1.5 m canopied DG set) with cable route to distro boards; keep clear of guest
  seating, tents and stage.
- Weather backup: open-ground receptions include tent + covered backup areas in templates; day
  sheet includes load-in/setup/show/strike and weather call times.
- Exhibition/trade shows: booth grids with minimum 10 ft (3 m) main aisles (8 ft / 2.4 m only where
  allowed), no-build zones, utility points, fire equipment access, hall capacity posted.

## 4. Floor-plan drawing conventions (legend, dimensions, symbols)

- Title block should include: event name, room/hall, date/version, prepared-by, capacity / setup
  style, scale and grid, key dimensions.
- Legend box lists symbols used for drape/tents/stage/AV/power/service areas, exits, clear and
  no-build zones, cylinders/columns, first aid, fire equipment.
- Dimensions should be shown for room perimeter, aisles, exits, stage, and clearances.
- Common object footprints: portable toilet 1.2 × 1.2 m, accessible WC 2 × 2 m, generator
  ~1.5 × 0.7 m to 3 × 1.5 m, crowd barrier 2.5 m segment, marquee 6 × 6 to 9 × 12 m, stage deck
  4 × 8 ft (1.22 × 2.44 m), riser heights 8–40 in, round table 72 in, chairs ≈ 0.5 × 0.5 m.
- Symbols are original parametric drawings by Eventalogy — no CAD blocks copied from proprietary
  libraries.

## 5. How this was applied in Studio

- **Library** (`src/components/wedding3d/library.ts`, `objectBuilders.ts`): tents (German hangar,
  pagoda, shamiana), entry gate, flooring deck, portable/accessible toilets, cooler, green room,
  security post, generator, distro box, stage ramp, box-truss lighting bar, moving head, follow
  spot, chandelier, mic on stand, rectangular banquet table, chiavari & banquet chair rows, stage
  backdrop, carpet walkway, SFX zone, plus existing round/cabaret/cocktail tables, stage, LED wall,
  truss, line array, barricade, buffet, bar, registration desk, mandap, etc.
- **Templates** (`src/components/wedding3d/presets.ts`): event presets for open-ground wedding
  reception and sangeet, plus `EVENT_LAYOUT_TEMPLATES` covering wedding open-ground, sangeet,
  corporate conference, exhibition, concert/festival, birthday, campus convocation and the six
  seating styles with Essential / Celebration / Corporate density.
- **Validation** (`src/components/wedding3d/validation.ts`): aisle widths, exit blocking, table
  spacing, stage-front clearance, buffet queue, dance-floor buffer, service lanes, generator
  separation, SFX buffer, perimeter clearance — as warnings/errors with object ids.
- **Canvas** (`src/components/studio/PlanCanvas.tsx`): title block, dimension lines (width/depth),
  grid scale, layer legend with item counts, validation summary, type-specific symbols (stage front
  line, tent cross-bracing, truss X, buffet service edge, table settings, toilet/exit markers,
  walkway centreline) and richer per-object tooltips.
- **AI starter plans** (`src/components/studio/ChatPlanner.tsx` + `starterPlan.ts`): chat collects
  a grouped brief, generates 2–3 plan options, then adds missing planning essentials (registration,
  generator, restrooms, green room, security, cooler, distro, SFX) via a normal saved revision.
- **Tier gating**: planning fee & 3D mode from `GET /api/payments/planning-fee?eventValue=` (local
  fallback while backend rolls out): `< ₹2L` 2D only, `₹2L–₹5L` optional 3D toggle, `> ₹5L` 3D
  included. 3D remains view-only with no exports.

## Sources

- Palais des congrès de Montréal — Rules and requirements for event installations / Room setup
  standards: https://congresmtl.com/pdf/RULES-AND-REQUIREMENTS-FOR-EVENT-INSTALLATIONS_VF_Fi.pdf ,
  https://congresmtl.com/pdf/PCM_Room_Setup_Standards.pdf
- Claudelands — Floor plans and room set ups: https://claudelands.co.nz/assets/Venue-hire-information/Hirers-Guide/06.-floor-plans-and-room-set-ups-v1.1.pdf
- Special Event and Convention Planning Guide (seating plan / aisle widths): https://www.oversightdistrict.org/wp-content/uploads/2026/02/Policy_TempGuidelines2026.pdf
- Bright Event Planning Guide (square feet per guest, buffet clearance): https://www.bright.com/assets/upload/Bright-Event-Planning-Guide.pdf
- Staging the Event — Industry Foundations of Event Planning: https://uark.pressbooks.pub/eventplanning/chapter/staging-the-event/
- MyWeddingSource — Reception floor plan aisle width and service paths: https://myweddingsource.com/reception-floor-plan/
- EventRent AZ — Wedding reception layout: https://www.eventrentaz.com/blog/wedding-reception-layout/
- BCEC Event Safety and Design Guidelines: https://bcec.com.au/wp-content/uploads/BCEC-Event-Safety-Design-Guidelines.pdf
- IAEE Floor Plan Development Workbook: https://www.iaee.com/wp-content/uploads/2023/10/2023-Floor-Plan-Development-Workbook.pdf
- McCormick Place floor plan standards: https://www.mccormickplace.com/wp-content/uploads/2023/10/floor_plans-1023.pdf
- EventDiagram event object library (object dimensions reference): https://eventdiagram.com/features/event-object-library/
- CADXchange event/venue layout symbol sizes: https://cadxchange.net/resources/symbol-libraries/event-venue-layout-symbols
- TrafficCAD event planning object catalog: https://www.trafficcad.com/docs/user-guide/event-planning/
- Banquet hall layout guide (Otelsan): https://banquetequipment.com.tr/articles/banquet-hall-layout-guide/
