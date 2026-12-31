import type { CatalogEquipmentItem, CustomComponent, Layer, LibraryItem } from "./types";

export const LIBRARY_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: "all", label: "All" },
  { id: "Structure", label: "Structure" },
  { id: "Staging", label: "Staging" },
  { id: "Seating", label: "Seating" },
  { id: "Catering", label: "Catering" },
  { id: "Production", label: "Production" },
  { id: "Decor", label: "Decor" },
  { id: "CC0", label: "CC0" },
  { id: "Catalog", label: "Catalog" },
  { id: "Custom", label: "Custom" },
];

/**
 * Built-in parametric wedding pieces. Everything here is freeform (no
 * equipmentId), so placing it never creates a billable BOM line. Verified
 * catalog equipment is appended separately from /api/design/equipment.
 */
export const BUILTIN_LIBRARY: LibraryItem[] = [
  {
    id: "mandap",
    name: "Mandap Canopy",
    category: "Structure",
    type: "mandap",
    layer: "stage",
    shape: "rect",
    width: 5.2,
    depth: 3.8,
    height: 4.2,
    description: "Four-pillar golden mandap with drapes, marigold garlands and twin seats.",
    tags: ["mandap", "canopy", "altar", "stage"],
    keywords: ["mandap", "canopy", "altar", "wedding stage"],
    color: "#e6b84f",
  },
  {
    id: "floral_arch",
    name: "Floral Entrance Arch",
    category: "Structure",
    type: "floral_arch",
    layer: "decor",
    shape: "rect",
    width: 4.2,
    depth: 1.0,
    height: 3.4,
    description: "Blush and ivory floral arch on a gold frame.",
    tags: ["arch", "floral", "entrance", "gate"],
    keywords: ["floral arch", "flower arch", "arch", "entrance arch", "gate"],
    color: "#f2a8b5",
  },
  {
    id: "stage_extension",
    name: "Stage Platform 4×3m",
    category: "Structure",
    type: "stage_extension",
    layer: "stage",
    shape: "rect",
    width: 4,
    depth: 3,
    height: 0.6,
    description: "Low rosewood and marble stage riser with steps and gold edge.",
    tags: ["stage", "platform", "dais", "riser"],
    keywords: ["stage", "platform", "dais", "riser", "stage block"],
    color: "#8a5a3c",
  },
  {
    id: "led_wall",
    name: "LED Backdrop Wall",
    category: "Structure",
    type: "led_wall",
    layer: "equipment",
    shape: "rect",
    width: 4.0,
    depth: 0.55,
    height: 2.8,
    description: "Glowing LED video wall with a warm floral-gold display.",
    tags: ["led", "screen", "backdrop", "video wall"],
    keywords: ["led", "led wall", "screen", "video wall", "backdrop"],
    color: "#2a1c34",
  },
  {
    id: "dance_floor",
    name: "Dance Floor 5×5m",
    category: "Structure",
    type: "dance_floor",
    layer: "decor",
    shape: "rect",
    width: 5,
    depth: 5,
    height: 0.08,
    description: "Glossy ivory-and-gold dance floor with a soft glow edge.",
    tags: ["dance", "floor", "stage", "sangeet"],
    keywords: ["dance floor", "dancefloor", "dance", "floor"],
    color: "#f3e1b5",
  },
  {
    id: "round_table",
    name: "Round Table (8 seats)",
    category: "Seating",
    type: "round_table",
    layer: "seating",
    shape: "circle",
    width: 1.8,
    depth: 1.8,
    height: 0.75,
    description: "Banquet round table with linen, place settings, flowers and 8 chairs.",
    tags: ["table", "round table", "banquet", "seating"],
    keywords: ["round table", "table", "round tables", "banquet table"],
    metadata: { seats: 8 },
    color: "#f4ead8",
  },
  {
    id: "cabaret_table",
    name: "Cabaret Table (6 seats)",
    category: "Seating",
    type: "cabaret_table",
    layer: "seating",
    shape: "circle",
    width: 1.5,
    depth: 1.5,
    height: 0.75,
    description: "Smaller 1.5m table with six chairs and a floral centrepiece.",
    tags: ["cabaret", "table", "seating"],
    keywords: ["cabaret table", "cabaret", "small table"],
    metadata: { seats: 6 },
    color: "#f4ead8",
  },
  {
    id: "cocktail_table",
    name: "Cocktail Highboy",
    category: "Seating",
    type: "cocktail_table",
    layer: "seating",
    shape: "circle",
    width: 0.8,
    depth: 0.8,
    height: 1.05,
    description: "Standing cocktail table with linen, glasses and a small floral top.",
    tags: ["cocktail", "highboy", "standing", "table"],
    keywords: ["cocktail table", "cocktail highboy", "highboy", "cocktail", "standing table"],
    metadata: { seats: 4 },
    color: "#efe3ce",
  },
  {
    id: "sofa_lounge",
    name: "Lounge Sofa",
    category: "Seating",
    type: "sofa_lounge",
    layer: "seating",
    shape: "rect",
    width: 2.2,
    depth: 0.95,
    height: 0.85,
    description: "Ivory velvet sofa with gold frame for guest lounges.",
    tags: ["sofa", "lounge", "couch", "seating"],
    keywords: ["sofa", "lounge sofa", "couch", "settee"],
    metadata: { seats: 3 },
    color: "#eadfce",
  },
  {
    id: "chair_row",
    name: "Chair Row (4 seats)",
    category: "Seating",
    type: "chair_row",
    layer: "seating",
    shape: "rect",
    width: 2.2,
    depth: 0.55,
    height: 0.92,
    description: "Four gold chiavari chairs in a neat theatre row.",
    tags: ["chair", "chair row", "seats", "theatre"],
    keywords: ["chair", "chairs", "chair row", "seating row"],
    metadata: { seats: 4 },
    color: "#ddb85d",
  },
  {
    id: "buffet_counter",
    name: "Buffet Counter",
    category: "Catering",
    type: "buffet_counter",
    layer: "catering",
    shape: "rect",
    width: 2.4,
    depth: 0.95,
    height: 1.1,
    description: "Carved buffet counter with chafing dishes, lamps and florals.",
    tags: ["buffet", "food", "catering", "counter"],
    keywords: ["buffet", "buffet counter", "food counter", "catering counter", "food"],
    color: "#c99b56",
  },
  {
    id: "bar_counter",
    name: "Bar Counter",
    category: "Catering",
    type: "bar_counter",
    layer: "catering",
    shape: "rect",
    width: 2.6,
    depth: 0.95,
    height: 1.15,
    description: "Back-lit bar counter with bottle display and glassware.",
    tags: ["bar", "drinks", "counter", "beverage"],
    keywords: ["bar", "bar counter", "drinks counter", "beverage", "mocktail counter"],
    color: "#9b653c",
  },
  {
    id: "cake_table",
    name: "Cake Table",
    category: "Catering",
    type: "cake_table",
    layer: "catering",
    shape: "rect",
    width: 1.6,
    depth: 0.8,
    height: 0.95,
    description: "Draped cake table with a three-tier wedding cake.",
    tags: ["cake", "dessert", "table"],
    keywords: ["cake table", "cake", "dessert table"],
    color: "#f7eee2",
  },
  {
    id: "gift_table",
    name: "Gift Table",
    category: "Decor",
    type: "gift_table",
    layer: "decor",
    shape: "rect",
    width: 1.6,
    depth: 0.8,
    height: 0.95,
    description: "Elegant gift table with wrapped boxes and a floral garland.",
    tags: ["gift", "presents", "table"],
    keywords: ["gift table", "gifts", "gift", "presents"],
    color: "#e9d6b8",
  },
  {
    id: "dj_booth",
    name: "DJ Booth",
    category: "Production",
    type: "dj_booth",
    layer: "foh",
    shape: "rect",
    width: 3.0,
    depth: 1.2,
    height: 1.35,
    description: "DJ console with decks, laptop, speaker tops and an LED front.",
    tags: ["dj", "booth", "music", "sound"],
    keywords: ["dj", "dj booth", "music console", "console"],
    color: "#201d24",
  },
  {
    id: "speaker_stack",
    name: "Speaker Stack",
    category: "Production",
    type: "speaker_stack",
    layer: "equipment",
    shape: "rect",
    width: 0.75,
    depth: 0.75,
    height: 2.2,
    description: "Line-array style speaker stack with tripod stand.",
    tags: ["speaker", "sound", "audio", "pa"],
    keywords: ["speaker", "speakers", "speaker stack", "sound", "audio", "pa"],
    color: "#1c1b1f",
  },
  {
    id: "par_light",
    name: "Uplight / Par Light",
    category: "Production",
    type: "par_light",
    layer: "equipment",
    shape: "rect",
    width: 0.45,
    depth: 0.45,
    height: 1.25,
    description: "Warm LED par can on a floor stand with a soft light beam.",
    tags: ["light", "par", "uplight", "lamp"],
    keywords: ["par light", "uplight", "light", "lights", "lamp", "par can"],
    color: "#28232a",
  },
  {
    id: "lighting_truss",
    name: "Lighting Truss Tower",
    category: "Production",
    type: "lighting_truss",
    layer: "rigging",
    shape: "rect",
    width: 0.8,
    depth: 0.8,
    height: 3.6,
    description: "Aluminium truss tower with stage wash lights.",
    tags: ["truss", "rigging", "lights", "tower"],
    keywords: ["truss", "lighting truss", "truss tower", "rigging"],
    color: "#b9bcc2",
  },
  {
    id: "photo_booth",
    name: "Photo Booth Frame",
    category: "Decor",
    type: "photo_booth",
    layer: "decor",
    shape: "rect",
    width: 2.2,
    depth: 1.0,
    height: 2.6,
    description: "Gold floral photo frame with a ring light and props.",
    tags: ["photo", "booth", "camera", "selfie"],
    keywords: ["photo booth", "photobooth", "photo frame", "selfie booth"],
    color: "#e6c77a",
  },
  {
    id: "welcome_sign",
    name: "Welcome Sign",
    category: "Decor",
    type: "welcome_sign",
    layer: "decor",
    shape: "rect",
    width: 1.0,
    depth: 0.5,
    height: 1.75,
    description: "Gold easel welcome board with florals.",
    tags: ["welcome", "sign", "board", "easel"],
    keywords: ["welcome sign", "welcome board", "sign board", "sign", "easel"],
    color: "#e9d7ac",
  },
  {
    id: "flower_pillar",
    name: "Flower Pillar",
    category: "Decor",
    type: "flower_pillar",
    layer: "decor",
    shape: "circle",
    width: 0.6,
    depth: 0.6,
    height: 1.8,
    description: "Tall gold stand overflowing with fresh blush blooms.",
    tags: ["flowers", "pillar", "stand", "floral"],
    keywords: ["flower pillar", "flower stand", "floral pillar", "flowers", "pillar"],
    color: "#f0a6b2",
  },
  {
    id: "palm_planter",
    name: "Palm Planter",
    category: "Decor",
    type: "palm_planter",
    layer: "decor",
    shape: "circle",
    width: 0.8,
    depth: 0.8,
    height: 2.2,
    description: "Potted areca palm in a brass planter.",
    tags: ["palm", "plant", "planter", "green"],
    keywords: ["palm planter", "palm", "plant", "planter", "plant pot"],
    color: "#5d8b4e",
  },
  {
    id: "baraat_gate",
    name: "Baraat Welcome Gate",
    category: "Structure",
    type: "baraat_gate",
    layer: "decor",
    shape: "rect",
    width: 5.0,
    depth: 1.2,
    height: 3.8,
    description: "Grand double-pillar golden gate with marigold garlands, floral crowns and drapes.",
    tags: ["baraat", "gate", "welcome gate", "entry", "entrance"],
    keywords: ["baraat gate", "baraat", "welcome gate", "entry gate", "main gate"],
    color: "#e6b84f",
  },
  {
    id: "mehendi_swing",
    name: "Mehendi Swing",
    category: "Decor",
    type: "mehendi_swing",
    layer: "decor",
    shape: "rect",
    width: 2.6,
    depth: 1.4,
    height: 2.8,
    description: "Golden jhula with a cushioned seat, floral canopy and marigold strings.",
    tags: ["mehendi", "swing", "jhula", "seat"],
    keywords: ["mehendi swing", "mehendi", "swing", "jhula"],
    color: "#f4c63d",
  },
  {
    id: "haldi_backdrop",
    name: "Haldi Marigold Backdrop",
    category: "Decor",
    type: "haldi_backdrop",
    layer: "decor",
    shape: "rect",
    width: 3.4,
    depth: 0.8,
    height: 2.8,
    description: "Sunny yellow and orange drapes with marigold curtains, brass pots and mango leaves.",
    tags: ["haldi", "marigold", "backdrop", "yellow"],
    keywords: ["haldi backdrop", "haldi", "marigold backdrop", "haldi set"],
    color: "#f29a1f",
  },
  {
    id: "live_counter",
    name: "Live Counter",
    category: "Catering",
    type: "live_counter",
    layer: "catering",
    shape: "rect",
    width: 2.4,
    depth: 0.95,
    height: 1.15,
    description: "Live food station with warm back-lit panels, pans, glass guard and hanging sign.",
    tags: ["live", "counter", "chaat", "station", "food"],
    keywords: ["live counter", "live station", "chaat counter", "food stall", "live food"],
    color: "#b7791f",
  },
  {
    id: "podium",
    name: "Podium & Mic",
    category: "Structure",
    type: "podium",
    layer: "stage",
    shape: "rect",
    width: 1.2,
    depth: 0.8,
    height: 1.15,
    description: "Walnut and gold conference lectern with gooseneck microphone.",
    tags: ["podium", "lectern", "mic", "speaker", "corporate"],
    keywords: ["podium", "lectern", "mic stand", "speaker podium", "conference podium"],
    color: "#8a5a2b",
  },
  {
    id: "balloon_arch",
    name: "Balloon Arch",
    category: "Decor",
    type: "balloon_arch",
    layer: "decor",
    shape: "rect",
    width: 4.2,
    depth: 1.0,
    height: 3.2,
    description: "Colourful balloon arch with gold frame for birthdays and celebrations.",
    tags: ["balloon", "arch", "birthday", "party"],
    keywords: ["balloon arch", "balloons", "balloon", "birthday arch"],
    color: "#ff8fab",
  },
  {
    id: "line_array_speaker",
    name: "Line Array Speaker",
    category: "Production",
    type: "line_array_speaker",
    layer: "equipment",
    shape: "rect",
    width: 1.1,
    depth: 0.9,
    height: 4.2,
    description: "Tall flown/tower line-array speaker stack for concerts and big stages.",
    tags: ["speaker", "line array", "concert", "audio", "pa"],
    keywords: ["line array", "line array speaker", "speaker", "pa speaker", "concert speaker"],
    color: "#2d3138",
  },
  {
    id: "barricade",
    name: "Crowd Barricade",
    category: "Production",
    type: "barricade",
    layer: "circulation",
    shape: "rect",
    width: 2.0,
    depth: 0.35,
    height: 1.15,
    description: "Front-of-stage metal crowd barrier segment with reflective stripe.",
    tags: ["barricade", "barrier", "concert", "crowd"],
    keywords: ["barricade", "crowd barrier", "barrier", "fence", "front barrier"],
    color: "#9aa3ad",
  },
  {
    id: "food_stall",
    name: "Food Stall",
    category: "Catering",
    type: "food_stall",
    layer: "catering",
    shape: "rect",
    width: 2.4,
    depth: 1.2,
    height: 2.3,
    description: "Compact food stall with canopy, counter and signage for festivals and campus events.",
    tags: ["food", "stall", "festival", "campus", "catering"],
    keywords: ["food stall", "stall", "food counter", "festival food", "campus stall"],
    color: "#e07a5f",
  },
  {
    id: "registration_desk",
    name: "Registration Desk",
    category: "Structure",
    type: "registration_desk",
    layer: "foh",
    shape: "rect",
    width: 2.2,
    depth: 0.8,
    height: 1.0,
    description: "Welcome and registration counter with a simple campus banner panel.",
    tags: ["registration", "desk", "check-in", "campus", "entry"],
    keywords: ["registration desk", "registration", "check-in desk", "welcome desk", "entry desk"],
    color: "#3d7ea6",
  },
  {
    id: "festival_banner",
    name: "Festival Banner",
    category: "Decor",
    type: "festival_banner",
    layer: "decor",
    shape: "rect",
    width: 1.0,
    depth: 0.4,
    height: 2.8,
    description: "Tall vertical event banner for campus fests and concerts.",
    tags: ["banner", "flag", "festival", "campus", "sponsor"],
    keywords: ["festival banner", "banner", "flag banner", "campus banner", "standee"],
    color: "#d6b25e",
  },
];

/**
 * Curated CC0 / public-domain planning asset pack, authored by Eventalogy.
 * No attribution is required; assets are planning-only visuals and never priced.
 * Manifest: /cc0-library/manifest.json
 */
export const CC0_LIBRARY: LibraryItem[] = [
  {
    id: "cc0-chiavari-chair",
    name: "Chiavari Chair",
    category: "CC0",
    type: "cc0_chiavari_chair",
    layer: "seating",
    shape: "rect",
    width: 0.5,
    depth: 0.5,
    height: 0.95,
    description: "CC0 public-domain gold Chiavari chair with ivory cushion (planning-only visual).",
    tags: ["cc0", "chair", "chiavari", "seat", "banquet"],
    keywords: ["chair", "chiavari chair", "gold chair", "banquet chair", "cc0 chair"],
    metadata: { cc0: true, license: "CC0-1.0", planningOnly: true, billable: false, assetPack: "eventalogy-cc0-pack-v1" },
    color: "#d6b25e",
  },
  {
    id: "cc0-lounge-ottoman",
    name: "Lounge Ottoman",
    category: "CC0",
    type: "cc0_lounge_ottoman",
    layer: "seating",
    shape: "circle",
    width: 0.72,
    depth: 0.72,
    height: 0.45,
    description: "CC0 round cushioned ottoman with gold base ring (planning-only visual).",
    tags: ["cc0", "ottoman", "pouf", "lounge", "seating"],
    keywords: ["ottoman", "pouf", "stool", "lounge seat", "cc0 seating"],
    metadata: { cc0: true, license: "CC0-1.0", planningOnly: true, billable: false, assetPack: "eventalogy-cc0-pack-v1" },
    color: "#e6b4bd",
  },
  {
    id: "cc0-planter-box",
    name: "Hedge Planter Box",
    category: "CC0",
    type: "cc0_planter_box",
    layer: "decor",
    shape: "rect",
    width: 1.4,
    depth: 0.55,
    height: 0.95,
    description: "CC0 dark wood planter box with clipped hedge and gold trim (planning-only visual).",
    tags: ["cc0", "planter", "hedge", "greenery", "decor"],
    keywords: ["planter", "planter box", "hedge", "green wall", "cc0 decor"],
    metadata: { cc0: true, license: "CC0-1.0", planningOnly: true, billable: false, assetPack: "eventalogy-cc0-pack-v1" },
    color: "#5f8a5a",
  },
  {
    id: "cc0-pergola",
    name: "Pergola Canopy",
    category: "CC0",
    type: "cc0_pergola",
    layer: "decor",
    shape: "rect",
    width: 4.0,
    depth: 4.0,
    height: 3.2,
    description: "CC0 timber pergola canopy with ivory shade cloth (planning-only visual).",
    tags: ["cc0", "pergola", "canopy", "tent", "shade"],
    keywords: ["pergola", "canopy", "tent", "shade", "gazebo", "cc0"],
    metadata: { cc0: true, license: "CC0-1.0", planningOnly: true, billable: false, assetPack: "eventalogy-cc0-pack-v1" },
    color: "#b08d5b",
  },
  {
    id: "cc0-totem-lamp",
    name: "Totem Floor Lamp",
    category: "CC0",
    type: "cc0_totem_lamp",
    layer: "equipment",
    shape: "circle",
    width: 0.36,
    depth: 0.36,
    height: 1.8,
    description: "CC0 glowing totem uplight for lounges and red carpets (planning-only visual).",
    tags: ["cc0", "lamp", "totem", "uplight", "lighting"],
    keywords: ["lamp", "totem", "floor lamp", "uplight", "light", "cc0 lighting"],
    metadata: { cc0: true, license: "CC0-1.0", planningOnly: true, billable: false, assetPack: "eventalogy-cc0-pack-v1" },
    color: "#ffc16b",
  },
  {
    id: "cc0-dessert-cart",
    name: "Dessert Cart",
    category: "CC0",
    type: "cc0_dessert_cart",
    layer: "catering",
    shape: "rect",
    width: 1.6,
    depth: 0.8,
    height: 1.8,
    description: "CC0 vintage dessert cart with canopy and marble trays (planning-only visual).",
    tags: ["cc0", "cart", "dessert", "catering", "sweet"],
    keywords: ["dessert cart", "sweet cart", "candy cart", "catering cart", "cc0 catering"],
    metadata: { cc0: true, license: "CC0-1.0", planningOnly: true, billable: false, assetPack: "eventalogy-cc0-pack-v1" },
    color: "#c9a26a",
  },
  {
    id: "cc0-barrel-bar",
    name: "Barrel Bar",
    category: "CC0",
    type: "cc0_barrel_bar",
    layer: "catering",
    shape: "circle",
    width: 0.72,
    depth: 0.72,
    height: 1.05,
    description: "CC0 oak barrel cocktail table with brass hoops and marble top (planning-only visual).",
    tags: ["cc0", "barrel", "bar", "cocktail", "catering"],
    keywords: ["barrel bar", "barrel table", "bar table", "cocktail table", "cc0 bar"],
    metadata: { cc0: true, license: "CC0-1.0", planningOnly: true, billable: false, assetPack: "eventalogy-cc0-pack-v1" },
    color: "#8a6a43",
  },
  {
    id: "cc0-arch-backdrop",
    name: "Arch Backdrop",
    category: "CC0",
    type: "cc0_arch_backdrop",
    layer: "decor",
    shape: "rect",
    width: 3.0,
    depth: 0.5,
    height: 2.8,
    description: "CC0 gold arch frame with ivory panel for entry or stage backdrop (planning-only visual).",
    tags: ["cc0", "arch", "backdrop", "frame", "decor"],
    keywords: ["arch backdrop", "arch", "gold arch", "backdrop frame", "cc0 backdrop"],
    metadata: { cc0: true, license: "CC0-1.0", planningOnly: true, billable: false, assetPack: "eventalogy-cc0-pack-v1" },
    color: "#e6c27a",
  },
];

/**
 * Original parametric staging & rigging pieces authored by Eventalogy.
 * Inspired by common industry dimensions (290/300mm box truss, 2m segments,
 * 2x1m stage decks) but built from scratch as procedural Three.js geometry.
 * Planning-only visuals: never billable, no price, no load/engineering rating.
 * Reference notes: docs/STUDIO_3D_TRUSS_REFERENCE.md
 */
export const STAGING_LIBRARY: LibraryItem[] = [
  {
    id: "staging-box-truss-2m",
    name: "Box Truss Segment 2m (290mm)",
    category: "Staging",
    type: "staging_box_truss",
    layer: "rigging",
    shape: "rect",
    width: 2.0,
    depth: 0.29,
    height: 0.29,
    description:
      "Original 290mm box truss segment with four aluminium chords, diagonal lacing and bolted end plates. Planning-only visual, no load rating.",
    tags: ["staging", "truss", "box truss", "290mm", "300mm", "2m", "rigging", "aluminium"],
    keywords: [
      "box truss",
      "truss segment",
      "truss 2m",
      "2m truss",
      "290mm truss",
      "300mm truss",
      "truss",
      "stage truss",
      "rigging",
    ],
    metadata: {
      planningOnly: true,
      billable: false,
      original: true,
      referenceOnly: true,
      license: "Eventalogy original",
      standardSizeMm: 290,
      note: "Generic industry reference dimensions; not engineering or load data.",
    },
    color: "#c7cad0",
  },
  {
    id: "staging-truss-goalpost",
    name: "Truss Goalpost Portal 6×4.2m",
    category: "Staging",
    type: "staging_truss_goalpost",
    layer: "rigging",
    shape: "rect",
    width: 6.0,
    depth: 0.8,
    height: 4.2,
    description:
      "Ground-supported truss goalpost: two 290mm box-truss legs on steel base plates with outriggers and a top beam. Planning-only visual, no load rating.",
    tags: ["staging", "truss", "goalpost", "goal post", "portal", "frame", "arch", "rigging"],
    keywords: [
      "goalpost",
      "goal post",
      "truss goalpost",
      "truss portal",
      "portal frame",
      "truss frame",
      "truss arch",
      "stage portal",
      "entry arch",
      "truss",
      "rigging",
    ],
    metadata: {
      planningOnly: true,
      billable: false,
      original: true,
      referenceOnly: true,
      license: "Eventalogy original",
      standardSizeMm: 290,
      note: "Ground support shown for planning only; ballast and engineering are not verified.",
    },
    color: "#b9bcc2",
  },
  {
    id: "staging-truss-tower-par",
    name: "Truss Tower with Par Bar 4.5m",
    category: "Staging",
    type: "staging_truss_tower_par",
    layer: "rigging",
    shape: "rect",
    width: 2.4,
    depth: 1.2,
    height: 4.5,
    description:
      "Vertical box-truss tower on a ballasted base with a horizontal par light bar and warm wash fixtures. Planning-only visual.",
    tags: ["staging", "truss", "tower", "par bar", "light bar", "lighting", "rigging"],
    keywords: [
      "truss tower with par bar",
      "truss tower with par light",
      "truss tower light bar",
      "truss tower with lights",
      "truss tower",
      "lighting tower",
      "par bar",
      "par can tower",
      "light bar",
      "stage lighting tower",
      "truss",
      "rigging",
    ],
    metadata: {
      planningOnly: true,
      billable: false,
      original: true,
      referenceOnly: true,
      license: "Eventalogy original",
      standardSizeMm: 290,
      note: "Lighting placement visual only; no power, aiming or rigging certification.",
    },
    color: "#b9bcc2",
  },
  {
    id: "staging-stage-deck-2x1",
    name: "Modular Stage Deck 2×1m",
    category: "Staging",
    type: "staging_stage_deck",
    layer: "stage",
    shape: "rect",
    width: 2.0,
    depth: 1.0,
    height: 0.4,
    description:
      "Modular 2×1m staging deck with black non-slip top, aluminium frame and telescopic legs. Adjust height in Properties. Planning-only visual.",
    tags: ["staging", "stage", "deck", "platform", "riser", "modular", "stage deck"],
    keywords: [
      "stage deck",
      "stage platform",
      "modular stage",
      "stage riser",
      "stage block",
      "deck",
      "riser",
      "platform",
      "staging",
    ],
    metadata: {
      planningOnly: true,
      billable: false,
      original: true,
      referenceOnly: true,
      license: "Eventalogy original",
      moduleSizeM: "2x1",
      note: "Generic modular deck proportions; check actual deck load and height with vendor.",
    },
    color: "#25262b",
  },
  {
    id: "staging-stage-steps",
    name: "Stage Riser Steps",
    category: "Staging",
    type: "staging_stage_steps",
    layer: "stage",
    shape: "rect",
    width: 1.2,
    depth: 0.9,
    height: 0.6,
    description:
      "Modular stage access steps with aluminium stringers and anti-slip treads. Height sets the step count and Depth sets the run. Planning-only visual.",
    tags: ["staging", "stage", "steps", "stairs", "riser", "access", "staircase"],
    keywords: [
      "stage steps",
      "stage stairs",
      "riser steps",
      "stage access",
      "stairs",
      "steps",
      "staircase",
      "riser",
    ],
    metadata: {
      planningOnly: true,
      billable: false,
      original: true,
      referenceOnly: true,
      license: "Eventalogy original",
      stepRiserM: 0.18,
      note: "Simplified access steps for layout planning; verify building codes and handrails.",
    },
    color: "#9aa0a6",
  },
  {
    id: "staging-truss-led-wall",
    name: "Truss-Mounted LED Video Wall",
    category: "Staging",
    type: "staging_truss_led_wall",
    layer: "equipment",
    shape: "rect",
    width: 4.0,
    depth: 0.7,
    height: 2.8,
    description:
      "Modular LED video wall hung in a ground-supported box-truss frame with visible cabinet seams. Planning-only visual.",
    tags: ["staging", "truss", "led", "video wall", "screen", "vision", "rigging"],
    keywords: [
      "truss led wall",
      "led video wall",
      "video wall",
      "led screen",
      "truss screen",
      "led wall",
      "vision panel",
      "screen wall",
      "led",
      "screen",
    ],
    metadata: {
      planningOnly: true,
      billable: false,
      original: true,
      referenceOnly: true,
      license: "Eventalogy original",
      standardSizeMm: 290,
      note: "Screen size and pitch are visual estimates only; confirm cabinet spec with vendor.",
    },
    color: "#2a2340",
  },
];

/** Normalize an equipment category/name to a parametric 3D builder type. */
export function builderTypeForEquipment(category: string, name: string): string {
  const hay = `${category} ${name}`.toLowerCase();
  // Original staging/rigging builders (before generic stage/truss/led fallbacks).
  if (hay.includes("box truss") || hay.includes("truss segment") || /\btruss\s*[123](\.\d+)?\s*m\b/.test(hay)) return "staging_box_truss";
  if (hay.includes("goal post") || hay.includes("goalpost") || hay.includes("truss portal") || hay.includes("truss frame")) return "staging_truss_goalpost";
  if (hay.includes("truss tower") || hay.includes("lighting tower")) return "staging_truss_tower_par";
  if (hay.includes("stage deck") || hay.includes("modular stage") || hay.includes("stage riser")) return "staging_stage_deck";
  if (hay.includes("stage stair") || hay.includes("stage step") || hay.includes("riser step")) return "staging_stage_steps";
  if (hay.includes("truss") && (hay.includes("led") || hay.includes("screen") || hay.includes("video wall"))) return "staging_truss_led_wall";
  if (hay.includes("cocktail")) return "cocktail_table";
  if (hay.includes("cabaret")) return "cabaret_table";
  if (hay.includes("round_table") || hay.includes("round table") || hay.includes("banquet table")) return "round_table";
  if (hay.includes("classroom_table") || hay.includes("classroom table")) return "classroom_table";
  if (hay.includes("chair_row") || hay.includes("chair row")) return "chair_row";
  if (hay.includes("foh")) return "foh_desk";
  if (hay.includes("stage") || hay.includes("deck") || hay.includes("riser")) return "stage_extension";
  if (hay.includes("speaker") || hay.includes("subwoofer")) return hay.includes("line array") ? "line_array_speaker" : "speaker_stack";
  if (hay.includes("barricade") || hay.includes("barrier")) return "barricade";
  if (hay.includes("food stall") || hay.includes("stall")) return "food_stall";
  if (hay.includes("registration") || hay.includes("check-in")) return "registration_desk";
  if (hay.includes("banner")) return "festival_banner";
  if (hay.includes("truss")) return "lighting_truss";
  if (hay.includes("par") || hay.includes("uplight") || hay.includes("wash")) return "par_light";
  if (hay.includes("led") || hay.includes("screen")) return "led_wall";
  if (hay.includes("mandap")) return "mandap";
  if (hay.includes("chair")) return "chair_row";
  if (hay.includes("table")) return "round_table";
  if (hay.includes("sofa")) return "sofa_lounge";
  if (hay.includes("bar")) return "bar_counter";
  if (hay.includes("buffet") || hay.includes("catering")) return "buffet_counter";
  return "generic";
}

const LAYER_FALLBACK: Record<string, Layer> = {
  stage: "stage",
  seating: "seating",
  foh: "foh",
  circulation: "circulation",
  decor: "decor",
  catering: "catering",
  equipment: "equipment",
  power: "power",
  rigging: "rigging",
  annotation: "annotation",
};

export function catalogToLibraryItems(items: CatalogEquipmentItem[]): LibraryItem[] {
  const out: LibraryItem[] = [];
  const seen = new Set<string>();
  for (const raw of items || []) {
    const id = String(raw?.equipmentId || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const name = String(raw.name || raw.category || "Catalog item");
    const category = String(raw.category || "equipment");
    const type = builderTypeForEquipment(category, name);
    const circle =
      type === "round_table" || type === "cabaret_table" || type === "cocktail_table";
    const width = Number(raw.footprintWidthM);
    const depth = Number(raw.footprintDepthM);
    const height = Number(raw.heightM);
    const layerKey = String(raw.layer || "equipment");
    out.push({
      id: `catalog:${id}`,
      name,
      category: "Catalog",
      type,
      layer: LAYER_FALLBACK[layerKey] || "equipment",
      shape: circle ? "circle" : "rect",
      width: Number.isFinite(width) && width > 0 ? width : 1,
      depth: Number.isFinite(depth) && depth > 0 ? depth : 1,
      height: Number.isFinite(height) && height > 0 ? height : 1,
      description: `Verified catalog equipment${raw.categoryLabel ? ` · ${raw.categoryLabel}` : ""}. Linked to the priced BOM.`,
      equipmentId: id,
      tags: [raw.category, raw.categoryLabel, ...(raw.tags || [])].filter(Boolean).map(String),
      keywords: [name, category, raw.categoryLabel, ...(raw.tags || [])].filter(Boolean).map((v) => String(v).toLowerCase()),
      metadata:
        type === "round_table"
          ? { seats: 8 }
          : type === "cabaret_table"
            ? { seats: 6 }
            : type === "cocktail_table"
              ? { seats: 4 }
              : undefined,
      color: "#cfc4b2",
    });
  }
  return out;
}

export function customComponentToLibraryItem(component: CustomComponent): LibraryItem {
  const layer = (["stage", "seating", "foh", "circulation", "decor", "catering", "equipment"].includes(component.layer)
    ? component.layer
    : "decor") as LibraryItem["layer"];
  const firstColor = component.spec?.parts?.[0]?.color || "#d6b25e";
  return {
    id: `custom:${component.componentId}`,
    name: component.name || "Custom component",
    category: "Custom",
    type: "custom_component",
    layer,
    shape: "rect",
    width: Math.max(0.2, Number(component.widthM) || 1),
    depth: Math.max(0.2, Number(component.depthM) || 1),
    height: Math.max(0.15, Number(component.heightM) || 1),
    description: `${component.category} - AI custom, planning-only visual (no price added).`,
    tags: [component.category, "custom", "AI", "planning-only"],
    keywords: [
      component.name,
      component.category,
      component.description || "",
      "custom",
      "ai",
    ]
      .join(" ")
      .toLowerCase()
      .split(/\s+/),
    metadata: {
      customComponentId: component.componentId,
      custom: true,
      planningOnly: true,
      billable: false,
    },
    color: firstColor,
  };
}

/** Client-side resize/compress of a reference image to a small JPEG data URL for the backend vision call. */
export async function compressReferenceImage(file: File): Promise<string> {
  const maxDim = 448;
  const quality = 0.72;
  const drawToDataUrl = (source: CanvasImageSource, width: number, height: number): string => {
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not read this image.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  };
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        return drawToDataUrl(bitmap, bitmap.width, bitmap.height);
      } finally {
        bitmap.close?.();
      }
    } catch {
      // fall back to HTMLImageElement below
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Could not read this image."));
      element.src = url;
    });
    return drawToDataUrl(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function searchLibrary(items: LibraryItem[], query: string): LibraryItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  const tokens = q.split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    const hay = [item.name, item.type, item.category, item.description || "", ...(item.tags || []), ...(item.keywords || [])]
      .join(" ")
      .toLowerCase();
    return tokens.every((token) => hay.includes(token));
  });
}

export function libraryItemToAddObject(item: LibraryItem, x: number, y: number) {
  return {
    type: item.type,
    label: item.name,
    layer: item.layer,
    shape: item.shape,
    x,
    y,
    width: item.width,
    depth: item.depth,
    heightM: item.height,
    ...(item.metadata ? { metadata: item.metadata } : {}),
    ...(item.equipmentId ? { equipmentId: item.equipmentId } : {}),
  };
}
