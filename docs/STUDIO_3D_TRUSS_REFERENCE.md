# Studio 3D — Truss & Staging Reference Note

Last reviewed: 31 Dec 2026
Scope: Reference notes for the original parametric **Staging** library pieces in Studio 3D.
Status: Planning-only visual references. **Not** structural engineering, load tables or fabrication drawings.

## 1. Why this note exists

The Eventalogy development WhatsApp group shared staging/truss references (links and CAD/catalog files) that are mostly 2D CAD blocks, manufacturer catalogs and rigging references — not ready-made 3D models. This note records the public sources we checked and the generic industry dimensions we used, so the Studio library pieces stay honest, original and clearly planning-only.

## 2. Source links reviewed (public pages, 31 Dec 2026)

| Source | What we used it for | Notes |
| --- | --- | --- |
| <https://www.xsftruss.com/truss-drawings-library/> | Confirmed XSF offers 2D/3D truss drawing libraries (DWG, STP, SKP, STL, etc.) and lists box-truss sizes such as 12″×12″, 16″×16″, 20.5″×20.5″, 30″×20.5″. | Public drawing library page. We did **not** download or copy any CAD file. |
| <https://www.xsftruss.com/xsf-free-downloads/> | Confirmed XSF hosts free catalogs and drawing libraries. | Catalogs are free to download from XSF, but remain XSF copyrighted material. Not redistributed here. |
| <https://www.xsftruss.com/box-truss/> | Standard box-truss sizes, chord/diagonal tube descriptions and standard lengths 5′, 8′ and 10′ (custom lengths available). | Dimensions used only as generic facts. |
| <https://www.smartstage.com/> | General staging categories: modular stage kits, variable-height stage stairs, aluminum truss, crowd barriers, decks, rails, ramps, revolving stages. | Marketing site; used for concept names only. |
| <https://smartstage.com/stage_components> | Common deck modules (4′×4′, 4′×8′, 5′×5′), variable-height stairs (2–3′, 3–5′, 4–7′), stage frames/legs, 42″ high guardrails. | Public product listing. |
| <https://smartstage.com/aluminum_truss_products> | Common truss sizes 12″×12″, 16″×16″, 20.5″×20.5″; corner blocks, base plates, circular truss. | Public product listing. |
| <https://globaltruss.de/> | Confirmed Global Truss product families (F3x/F4x/F5x trussing, stage decks, towers, screens, stage barriers). | The linked PDF `2022_Constructions_Multi.pdf` is reachable (HTTP 200, application/pdf) but was not parsed/redistributed for this task. |
| <https://www.smartstage.com/mojo_barriers> | Crowd barrier concepts: interlocking straight barrier sections, rear step for security, steel frame. | Existing Studio "Crowd Barricade" already covers this concept, so no duplicate was added. |

Shared WhatsApp files (reference only, **not opened, copied or committed**): `Eurotruss CAD 2D.zip`, `65.Set of people CAD blocks.zip`, `Convention and Events Center CAD Drawings DWG.zip`, `PreRig_080926.zip`, `Catalog-Non-Truss-2024.pdf`, `Catalog-Stages-2024.pdf`, `Catalogus Truss 2026 Digital.pdf`, `Stage-Lighting.dwg`, `wedding-stage.dwg`.

## 3. Licensing and originality rules

- Manufacturer CAD files, drawing libraries, PDF catalogs and product photos are **proprietary** (© their owners). They are useful as factual references for common industry sizes, but we do not copy, convert, redistribute or claim them.
- Every Staging piece in Studio 3D is **original procedural geometry** written in this repository (`src/components/wedding3d/objectBuilders.ts`). No external meshes, textures, drawings or brand logos are imported.
- Library metadata marks these pieces `planningOnly: true`, `billable: false`, `original: true`, `license: "Eventalogy original"`.
- These pieces are **not CC0** and are **not a substitute for a rigger, structural engineer or venue approval**. Load ratings, ballast, wind, anchoring and certification must be checked by qualified people for the real event.

## 4. Standard industry dimensions used as reference

### 4.1 Box truss (generic reference estimates, rounded for planning)

| Item | Typical real-world value | Studio default | Notes |
| --- | --- | --- | --- |
| Light/utility box truss size | 290 mm / 300 mm square (≈ 12″×12″ = 305 mm) | 290 mm × 290 mm | 290/300 mm box truss is the common small stage/lighting section. |
| Other common box truss sizes | 16″×16″ (≈ 400 mm), 20.5″×20.5″ (≈ 520 mm), 30″×20.5″ (≈ 760×520 mm) | — | Larger sections exist for longer spans and heavier rigs. |
| Main chords | ≈ 50 mm OD aluminium tube (2″ OD × 1/8″ or 3/16″ wall) | 50 mm diameter | Four chords at the corners of the box. |
| Diagonal bracing | ≈ 25 mm OD aluminium tube (1″ OD) | 24 mm diameter | Zig-zag lacing on all four faces. |
| Standard segment lengths (US) | 5′, 8′, 10′ (≈ 1.52 m, 2.44 m, 3.05 m) | — | XSF lists 5/8/10 ft as standard, custom lengths available. |
| Common metric segment lengths | 1 m, 2 m, 3 m (also 0.5 m, 2.5 m, 4 m) | 2.0 m | 2 m straight segment is the default Studio piece. |
| Connections | Bolt plates (M12/M16 bolts) or fork-end/spigot with clevis pins | End connector blocks | Studio shows simplified end blocks, not real bolt patterns. |

### 4.2 Stage decks, risers, stairs and rails

| Item | Typical real-world value | Studio default | Notes |
| --- | --- | --- | --- |
| Modular stage deck (metric) | 2 m × 1 m, 1 m × 1 m, 2 m × 2 m | 2.0 m × 1.0 m | Black non-slip (hexigrip-style) top, aluminium frame. |
| Modular stage deck (US) | 4′×4′ (≈ 1.22 m), 4′×8′ (≈ 1.22×2.44 m), 5′×5′ (≈ 1.52 m) | — | Smartstage listings; treated as equivalent generic modules. |
| Deck heights | 0.2 m, 0.4 m, 0.6 m, 0.8 m, 1.0 m, 1.2 m; often variable 0.6–2.1 m (2–7 ft) frames | 0.4 m | Studio heights are editable in Properties. |
| Stage stairs | Adjustable 0.6–0.9 m (2–3′), 0.9–1.5 m (3–5′), 1.2–2.1 m (4–7′) | 0.6 m | Studio derives step count from height. |
| Step riser / tread | Riser ≈ 0.15–0.20 m, tread ≈ 0.28–0.30 m | Riser ≈ 0.18 m, tread from depth | Human-factors rule of thumb, not a code claim. |
| Guardrail | 42″ (≈ 1.07 m) high, 3′/4′/8′ (≈ 0.9/1.2/2.4 m) sections | Not modelled as a separate piece | Stairs/decks stay within their bounding height. |
| ADA ramp | ≈ 1:12 slope (reference only) | Not modelled | Would need a dedicated parametric ramp piece. |

### 4.3 Rigging and configuration concepts

- **Goalpost / portal frame**: two vertical box-truss legs on base plates with outriggers, joined by a horizontal box-truss top beam. Used as stage portals, entry arches and LED/speaker support.
- **Ground-support tower**: vertical truss on a ballasted/outrigger base, often with a sleeve block, head block, top section and chain hoist. Studio shows a simplified tower on a steel base.
- **Light bar / par bar**: horizontal truss or pipe across the top of a tower carrying par cans/wash fixtures, aimed at the stage/audience.
- **Truss corner block / cube**: 2-way to 5-way corner blocks join straight segments at 90°.
- **Truss-mounted LED wall**: modular LED cabinets hung in a truss frame or flown from a top beam. Studio adds a ground-supported truss frame with cabinet seams.
- **Crowd barrier / bike rack**: interlocking ~2 m wide, ~1.1–1.2 m high steel barrier sections with feet; existing Studio "Crowd Barricade" (Production) already covers this, so no duplicate was added.
- **Chain hoist (motor)**, **pick points**, **span sets**, **safety bonds** and **ballast** are real rigging concerns; Studio only hints at base plates/outriggers visually.

## 5. Studio 3D Staging pieces (original, parametric)

All pieces live in the **Staging** library category (`STAGING_LIBRARY` in `src/components/wedding3d/library.ts`) and are built procedurally in `objectBuilders.ts` (`staging_*` builders). Each scales from the object's Width / Depth / Height in Properties and is planning-only with no price.

| Library piece | Type | Default W × D × H (m) | Parametric behaviour |
| --- | --- | --- | --- |
| Box Truss Segment 2m (290mm) | `staging_box_truss` | 2.0 × 0.29 × 0.29 | Length = Width; cross-section = Depth × Height; lacing bays recalculate. |
| Truss Goalpost Portal 6×4.2m | `staging_truss_goalpost` | 6.0 × 0.8 × 4.2 | Span = Width; overall height = Height; base outriggers = Depth. Legs + top beam are 290 mm box truss. |
| Truss Tower with Par Bar 4.5m | `staging_truss_tower_par` | 2.4 × 1.2 × 4.5 | Light-bar span = Width; base footprint = Depth; height = Height. Fixture count scales with Width. |
| Modular Stage Deck 2×1m | `staging_stage_deck` | 2.0 × 1.0 × 0.4 | Deck size = Width × Depth; deck top = Height; legs telescope; leg count grows with size. |
| Stage Riser Steps | `staging_stage_steps` | 1.2 × 0.9 × 0.6 | Width = step width; Height sets riser count; Depth sets total run / tread depth. |
| Truss-Mounted LED Video Wall | `staging_truss_led_wall` | 4.0 × 0.7 × 2.8 | Frame span = Width; cabinet size = Depth; total height = Height; LED cabinet grid recalculates. |

## 6. What we deliberately did not do

- No manufacturer CAD (DWG/STP/SKP/STL/DAE), PDF catalogs or photos were added to the repo.
- No billable catalog prices, equipment IDs or vendor links were created for these visuals.
- No load ratings, engineering stamps or "certified" claims are attached to any piece.
- Existing "Crowd Barricade" was kept instead of adding a duplicate barrier.
