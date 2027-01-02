export interface ParsedEventBrief {
  rawText: string;
  isExample: boolean;
  eventType: string;
  guests: number | null;
  guestsLabel: string;
  city: string | null;
  setting: string;
  budgetLabel: string;
  spaceEstimate: string;
  lengthM: number;
  widthM: number;
  headline: string;
  metaLine: string;
  assistantReply: string;
  chips: string[];
  budgetSplit: Array<{ label: string; pct: number; color: string }>;
  extrasLabel: string;
  extras: string[];
  nextSteps: string[];
}

export const HERO_QUICK_PROMPTS = [
  {
    label: "Wedding",
    prompt: "December wedding for 300 guests in Raipur with mandap & dinner",
  },
  {
    label: "Corporate summit",
    prompt: "Corporate summit for 250 delegates in Mumbai with stage & breakout zone",
  },
  {
    label: "Celebration",
    prompt: "Evening anniversary celebration for 80 guests on an outdoor lawn in Jaipur",
  },
  {
    label: "College fest",
    prompt: "2-day campus fest for 1,200 students in Raipur with main concert stage",
  },
] as const;

export const DEFAULT_HERO_PROMPT = HERO_QUICK_PROMPTS[0].prompt;

const KNOWN_CITIES: Record<string, string> = {
  raipur: "Raipur",
  durg: "Durg",
  bhilai: "Bhilai",
  bilaspur: "Bilaspur",
  mumbai: "Mumbai",
  delhi: "Delhi",
  ncr: "Delhi NCR",
  noida: "Noida",
  gurgaon: "Gurugram",
  gurugram: "Gurugram",
  bengaluru: "Bengaluru",
  bangalore: "Bengaluru",
  hyderabad: "Hyderabad",
  pune: "Pune",
  jaipur: "Jaipur",
  ahmedabad: "Ahmedabad",
  kolkata: "Kolkata",
  chennai: "Chennai",
  indore: "Indore",
  bhopal: "Bhopal",
  nagpur: "Nagpur",
  goa: "Goa",
  udaipur: "Udaipur",
  jodhpur: "Jodhpur",
  lucknow: "Lucknow",
  chandigarh: "Chandigarh",
  surat: "Surat",
  kochi: "Kochi",
};

const STOP_CITY_WORDS = new Set([
  "january", "february", "march", "april", "may", "june", "july", "august",
  "september", "october", "november", "december", "india", "outdoor", "indoor",
  "stage", "hall", "lawn", "hotel", "budget", "with", "under", "total", "mind",
  "mindset", "raipur-style", "evening", "morning", "night",
]);

function detectEventType(lower: string): string {
  if (/wedding|sangeet|haldi|mehendi|reception|shaadi|baraat|mandap/.test(lower)) {
    return "Wedding";
  }
  if (/summit|conference|corporate|conclave|offsite|workshop|townhall|seminar|delegate/.test(lower)) {
    return "Corporate summit";
  }
  if (/campus|college|fest|hackathon|university|student/.test(lower)) {
    return "College fest";
  }
  if (/concert|music|dj|show|festival|live|comedy|gala/.test(lower)) {
    return "Live show";
  }
  if (/anniversary|birthday|party|engagement|roka|baby shower|celebration/.test(lower)) {
    return "Celebration";
  }
  if (/expo|exhibition|trade show|fair|launch/.test(lower)) {
    return "Exhibition";
  }
  return "Event";
}

function detectGuests(text: string): number | null {
  const match = text.match(/(\d[\d,]{0,5})\s*(?:\+\s*)?(guests?|people|pax|delegates?|students?|attendees?|persons?)/i);
  if (match) {
    const num = Number(match[1].replace(/,/g, ""));
    if (Number.isFinite(num) && num >= 10 && num <= 100000) return num;
  }
  const forMatch = text.match(/\bfor\s+(\d[\d,]{1,4})\b/i);
  if (forMatch) {
    const num = Number(forMatch[1].replace(/,/g, ""));
    if (Number.isFinite(num) && num >= 10 && num <= 100000) return num;
  }
  return null;
}

function detectCity(text: string, lower: string): string | null {
  for (const [key, label] of Object.entries(KNOWN_CITIES)) {
    const re = new RegExp(`\\b${key}\\b`, "i");
    if (re.test(lower)) return label;
  }
  const inMatch = text.match(/\bin\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
  if (inMatch) {
    const candidate = inMatch[1].trim();
    if (!STOP_CITY_WORDS.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return null;
}

function detectSetting(lower: string): string {
  if (/outdoor|lawn|garden|open air|ground|beach|poolside|rooftop|terrace/.test(lower)) {
    return "Outdoor layout";
  }
  if (/indoor|hall|banquet|auditorium|ballroom|convention|hotel|ac hall/.test(lower)) {
    return "Indoor hall";
  }
  return "Indoor or outdoor";
}

function detectBudget(text: string): string {
  const rupeeMatch = text.match(/(?:under\s+|budget\s+)?(?:₹|rs\.?|inr)\s*([\d,.]+\s*(?:l|lac|lakh|lakhs|cr|crore|k)?)/i);
  if (rupeeMatch) return `₹${rupeeMatch[1].trim()} target`;
  const plainMatch = text.match(/\b([\d,.]+)\s*(lakh|lakhs|lac|cr|crore)\b/i);
  if (plainMatch) return `₹${plainMatch[1]} ${plainMatch[2]}`;
  return "Quote pending";
}

function estimateDimensions(
  guests: number | null,
  eventType: string,
  setting: string
): { lengthM: number; widthM: number; label: string } {
  const effectiveGuests = guests || 120;
  const sqMPerGuest =
    eventType === "College fest" || eventType === "Live show"
      ? 0.9
      : eventType === "Corporate summit"
        ? 1.4
        : 1.6;
  const total = Math.max(80, Math.round(effectiveGuests * sqMPerGuest * 1.2));
  const widthM = Math.max(10, Math.round(Math.sqrt(total / 1.25)));
  const lengthM = Math.max(12, Math.round(total / widthM));
  const note = setting === "Outdoor layout" ? "ground" : "floor";
  return {
    lengthM,
    widthM,
    label: guests ? `~${lengthM} × ${widthM}m ${note} (rough)` : "Set room size in 2D Studio",
  };
}

function getBudgetSplit(eventType: string): Array<{ label: string; pct: number; color: string }> {
  switch (eventType) {
    case "Corporate summit":
      return [
        { label: "Stage, LED & AV", pct: 30, color: "#D4AF37" },
        { label: "Venue & seating", pct: 26, color: "#F5D77A" },
        { label: "Delegate F&B & kits", pct: 18, color: "#B8860B" },
        { label: "Vendor crew & SLA", pct: 16, color: "#78350F" },
        { label: "Buffer & ops", pct: 10, color: "#34D399" },
      ];
    case "College fest":
    case "Live show":
      return [
        { label: "Stage, sound & lighting", pct: 38, color: "#D4AF37" },
        { label: "Permissions & gating", pct: 22, color: "#F5D77A" },
        { label: "Power & vendor crew", pct: 20, color: "#B8860B" },
        { label: "Security & safety", pct: 10, color: "#78350F" },
        { label: "Contingency buffer", pct: 10, color: "#34D399" },
      ];
    case "Celebration":
      return [
        { label: "Venue & catering", pct: 34, color: "#D4AF37" },
        { label: "Decor & lighting", pct: 22, color: "#F5D77A" },
        { label: "Gifting & return favours", pct: 16, color: "#B8860B" },
        { label: "Photo, DJ & cake", pct: 18, color: "#78350F" },
        { label: "Contingency buffer", pct: 10, color: "#34D399" },
      ];
    default:
      return [
        { label: "Venue & catering", pct: 32, color: "#D4AF37" },
        { label: "Decor, stage & lights", pct: 18, color: "#F5D77A" },
        { label: "Jewellery & outfits", pct: 20, color: "#B8860B" },
        { label: "Gifting & favours", pct: 12, color: "#78350F" },
        { label: "Photo, DJ & buffer", pct: 18, color: "#34D399" },
      ];
  }
}

function getCategoryExtras(eventType: string): { label: string; items: string[] } {
  switch (eventType) {
    case "Corporate summit":
      return {
        label: "Vendor info",
        items: ["GST & SLA", "AV crew list", "Power load", "Venue permits"],
      };
    case "College fest":
    case "Live show":
      return {
        label: "Vendor info",
        items: ["Sound/police NOC", "Security crew", "DG backup", "Run-of-show"],
      };
    case "Celebration":
      return {
        label: "Also plan",
        items: ["Return gifts", "Catering menu", "Cake", "DJ & photo"],
      };
    default:
      return {
        label: "Also plan",
        items: ["Jewellery", "Gifting & trousseau", "Catering", "Outfits"],
      };
  }
}

export function parseEventBrief(rawInput: string): ParsedEventBrief {
  const trimmed = rawInput.trim();
  const isExample = trimmed.length === 0;
  const rawText = isExample ? DEFAULT_HERO_PROMPT : trimmed;
  const lower = rawText.toLowerCase();

  const eventType = detectEventType(lower);
  const guests = detectGuests(rawText);
  const city = detectCity(rawText, lower);
  const setting = detectSetting(lower);
  const budgetLabel = detectBudget(rawText);
  const { lengthM, widthM, label: spaceEstimate } = estimateDimensions(guests, eventType, setting);
  const guestsLabel = guests ? `${guests.toLocaleString("en-IN")} guests` : "Guests TBD";

  const headline = guests ? `${eventType} · ${guestsLabel}` : `${eventType} brief`;
  const metaParts = [city || "City TBD", setting, budgetLabel];
  const metaLine = metaParts.join(" · ");

  const assistantReply = isExample
    ? "Type your own event on the left to watch this draft brief adapt live — then open it inside the 2D & 3D Studio."
    : `Drafting a ${eventType.toLowerCase()} brief${guests ? ` for ${guestsLabel}` : ""}${city ? ` in ${city}` : ""}. Suggested starter footprint: ${spaceEstimate}. Confirm exact size, exits & quotes in Studio.`;

  const chips = [
    city ? `City: ${city}` : "Pick city in Studio",
    `Space: ${spaceEstimate}`,
    "Human check before booking",
  ];

  const nextSteps = [
    "Review & edit your 5-step brief inside Studio",
    "Place stage, seating & exits on the 2D canvas",
    "Walk the space in 3D & confirm partner quotes",
  ];

  const categoryExtras = getCategoryExtras(eventType);

  return {
    rawText,
    isExample,
    eventType,
    guests,
    guestsLabel,
    city,
    setting,
    budgetLabel,
    spaceEstimate,
    lengthM,
    widthM,
    headline,
    metaLine,
    assistantReply,
    chips,
    budgetSplit: getBudgetSplit(eventType),
    extrasLabel: categoryExtras.label,
    extras: categoryExtras.items,
    nextSteps,
  };
}
