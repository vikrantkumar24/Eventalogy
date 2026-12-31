/**
 * Lightweight India city-coordinate lookup + Haversine distance helper
 * for strict city-first + nearby geo-locked partner discovery.
 */

export interface CityCoord {
  city: string;
  state: string;
  lat: number;
  lng: number;
}

export const INDIA_CITY_COORDS: CityCoord[] = [
  // Chhattisgarh & Central India
  { city: "raipur", state: "chhattisgarh", lat: 21.2514, lng: 81.6296 },
  { city: "bhilai", state: "chhattisgarh", lat: 21.1938, lng: 81.3509 },
  { city: "durg", state: "chhattisgarh", lat: 21.1904, lng: 81.2849 },
  { city: "bilaspur", state: "chhattisgarh", lat: 22.0797, lng: 82.1409 },
  { city: "korba", state: "chhattisgarh", lat: 22.3595, lng: 82.7501 },
  { city: "rajnandgaon", state: "chhattisgarh", lat: 21.0972, lng: 81.0372 },
  { city: "jagdalpur", state: "chhattisgarh", lat: 19.0785, lng: 82.0216 },
  { city: "ambikapur", state: "chhattisgarh", lat: 23.1189, lng: 83.1954 },
  { city: "nagpur", state: "maharashtra", lat: 21.1458, lng: 79.0882 },
  { city: "jabalpur", state: "madhya pradesh", lat: 23.1815, lng: 79.9864 },
  { city: "balaghat", state: "madhya pradesh", lat: 21.8129, lng: 80.1838 },
  { city: "seoni", state: "madhya pradesh", lat: 22.0869, lng: 79.5435 },
  { city: "umaria", state: "madhya pradesh", lat: 23.5245, lng: 80.8365 },
  { city: "indore", state: "madhya pradesh", lat: 22.7196, lng: 75.8577 },
  { city: "bhopal", state: "madhya pradesh", lat: 23.2599, lng: 77.4126 },
  { city: "gwalior", state: "madhya pradesh", lat: 26.2183, lng: 78.1828 },
  { city: "ujjain", state: "madhya pradesh", lat: 23.1765, lng: 75.7885 },
  // Maharashtra & West
  { city: "mumbai", state: "maharashtra", lat: 19.076, lng: 72.8777 },
  { city: "shirdi", state: "maharashtra", lat: 19.7667, lng: 74.4774 },
  { city: "ahmednagar", state: "maharashtra", lat: 19.0948, lng: 74.748 },
  { city: "solapur", state: "maharashtra", lat: 17.6599, lng: 75.9064 },
  { city: "kolhapur", state: "maharashtra", lat: 16.705, lng: 74.2433 },
  { city: "amravati", state: "maharashtra", lat: 20.9374, lng: 77.7796 },
  { city: "dhamtari", state: "chhattisgarh", lat: 20.7074, lng: 81.5499 },
  { city: "mahasamund", state: "chhattisgarh", lat: 21.108, lng: 82.0994 },
  { city: "raigarh", state: "chhattisgarh", lat: 21.8974, lng: 83.395 },
  { city: "katni", state: "madhya pradesh", lat: 23.8343, lng: 80.3894 },
  { city: "satna", state: "madhya pradesh", lat: 24.5772, lng: 80.8272 },
  { city: "rewa", state: "madhya pradesh", lat: 24.5362, lng: 81.3037 },
  { city: "chhindwara", state: "madhya pradesh", lat: 22.0574, lng: 78.9382 },
  { city: "mathura", state: "uttar pradesh", lat: 27.4924, lng: 77.6737 },
  { city: "vrindavan", state: "uttar pradesh", lat: 27.5806, lng: 77.7006 },
  { city: "haridwar", state: "uttarakhand", lat: 29.9457, lng: 78.1642 },
  { city: "rishikesh", state: "uttarakhand", lat: 30.0869, lng: 78.2676 },
  { city: "shimla", state: "himachal pradesh", lat: 31.1048, lng: 77.1734 },
  { city: "warangal", state: "telangana", lat: 17.9689, lng: 79.5941 },
  { city: "tirupati", state: "andhra pradesh", lat: 13.6288, lng: 79.4192 },
  { city: "salem", state: "tamil nadu", lat: 11.6643, lng: 78.146 },
  { city: "kozhikode", state: "kerala", lat: 11.2588, lng: 75.7804 },
  { city: "siliguri", state: "west bengal", lat: 26.7271, lng: 88.3953 },
  { city: "dhanbad", state: "jharkhand", lat: 23.7957, lng: 86.4304 },
  { city: "navi mumbai", state: "maharashtra", lat: 19.033, lng: 73.0297 },
  { city: "thane", state: "maharashtra", lat: 19.2183, lng: 72.9781 },
  { city: "pune", state: "maharashtra", lat: 18.5204, lng: 73.8567 },
  { city: "nashik", state: "maharashtra", lat: 19.9975, lng: 73.7898 },
  { city: "aurangabad", state: "maharashtra", lat: 19.8762, lng: 75.3433 },
  { city: "chhatrapati sambhajinagar", state: "maharashtra", lat: 19.8762, lng: 75.3433 },
  { city: "lonavala", state: "maharashtra", lat: 18.7546, lng: 73.4062 },
  { city: "alibaug", state: "maharashtra", lat: 18.6414, lng: 72.8722 },
  { city: "goa", state: "goa", lat: 15.2993, lng: 74.124 },
  { city: "panaji", state: "goa", lat: 15.4909, lng: 73.8278 },
  { city: "ahmedabad", state: "gujarat", lat: 23.0225, lng: 72.5714 },
  { city: "gandhinagar", state: "gujarat", lat: 23.2156, lng: 72.6369 },
  { city: "surat", state: "gujarat", lat: 21.1702, lng: 72.8311 },
  { city: "vadodara", state: "gujarat", lat: 22.3072, lng: 73.1812 },
  { city: "rajkot", state: "gujarat", lat: 22.3039, lng: 70.8022 },
  // North & NCR
  { city: "delhi", state: "delhi", lat: 28.6139, lng: 77.209 },
  { city: "new delhi", state: "delhi", lat: 28.6139, lng: 77.209 },
  { city: "noida", state: "uttar pradesh", lat: 28.5355, lng: 77.391 },
  { city: "greater noida", state: "uttar pradesh", lat: 28.4744, lng: 77.504 },
  { city: "gurugram", state: "haryana", lat: 28.4595, lng: 77.0266 },
  { city: "gurgaon", state: "haryana", lat: 28.4595, lng: 77.0266 },
  { city: "faridabad", state: "haryana", lat: 28.4089, lng: 77.3178 },
  { city: "ghaziabad", state: "uttar pradesh", lat: 28.6692, lng: 77.4538 },
  { city: "jaipur", state: "rajasthan", lat: 26.9124, lng: 75.7873 },
  { city: "udaipur", state: "rajasthan", lat: 24.5854, lng: 73.7125 },
  { city: "jodhpur", state: "rajasthan", lat: 26.2389, lng: 73.0243 },
  { city: "ajmer", state: "rajasthan", lat: 26.4499, lng: 74.6399 },
  { city: "kota", state: "rajasthan", lat: 25.2138, lng: 75.8648 },
  { city: "chandigarh", state: "chandigarh", lat: 30.7333, lng: 76.7794 },
  { city: "mohali", state: "punjab", lat: 30.7046, lng: 76.7179 },
  { city: "panchkula", state: "haryana", lat: 30.6942, lng: 76.8606 },
  { city: "ludhiana", state: "punjab", lat: 30.901, lng: 75.8573 },
  { city: "amritsar", state: "punjab", lat: 31.634, lng: 74.8723 },
  { city: "dehradun", state: "uttarakhand", lat: 30.3165, lng: 78.0322 },
  { city: "lucknow", state: "uttar pradesh", lat: 26.8467, lng: 80.9462 },
  { city: "kanpur", state: "uttar pradesh", lat: 26.4499, lng: 80.3319 },
  { city: "varanasi", state: "uttar pradesh", lat: 25.3176, lng: 82.9739 },
  { city: "agra", state: "uttar pradesh", lat: 27.1767, lng: 78.0081 },
  { city: "prayagraj", state: "uttar pradesh", lat: 25.4358, lng: 81.8463 },
  // South
  { city: "bengaluru", state: "karnataka", lat: 12.9716, lng: 77.5946 },
  { city: "bangalore", state: "karnataka", lat: 12.9716, lng: 77.5946 },
  { city: "mysuru", state: "karnataka", lat: 12.2958, lng: 76.6394 },
  { city: "mysore", state: "karnataka", lat: 12.2958, lng: 76.6394 },
  { city: "mangaluru", state: "karnataka", lat: 12.9141, lng: 74.856 },
  { city: "hyderabad", state: "telangana", lat: 17.385, lng: 78.4867 },
  { city: "secunderabad", state: "telangana", lat: 17.4399, lng: 78.4983 },
  { city: "chennai", state: "tamil nadu", lat: 13.0827, lng: 80.2707 },
  { city: "coimbatore", state: "tamil nadu", lat: 11.0168, lng: 76.9558 },
  { city: "madurai", state: "tamil nadu", lat: 9.9252, lng: 78.1198 },
  { city: "kochi", state: "kerala", lat: 9.9312, lng: 76.2673 },
  { city: "thiruvananthapuram", state: "kerala", lat: 8.5241, lng: 76.9366 },
  { city: "visakhapatnam", state: "andhra pradesh", lat: 17.6868, lng: 83.2185 },
  { city: "vijayawada", state: "andhra pradesh", lat: 16.5062, lng: 80.648 },
  // East
  { city: "kolkata", state: "west bengal", lat: 22.5726, lng: 88.3639 },
  { city: "howrah", state: "west bengal", lat: 22.5958, lng: 88.2636 },
  { city: "bhubaneswar", state: "odisha", lat: 20.2961, lng: 85.8245 },
  { city: "cuttack", state: "odisha", lat: 20.4625, lng: 85.883 },
  { city: "ranchi", state: "jharkhand", lat: 23.3441, lng: 85.3096 },
  { city: "jamshedpur", state: "jharkhand", lat: 22.8046, lng: 86.2029 },
  { city: "patna", state: "bihar", lat: 25.5941, lng: 85.1376 },
  { city: "guwahati", state: "assam", lat: 26.1445, lng: 91.7362 },
];

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function findCityCoord(text: string): CityCoord | null {
  const norm = text.trim().toLowerCase();
  if (!norm) return null;
  // Exact city match first
  const exact = INDIA_CITY_COORDS.find((c) => norm === c.city || norm.startsWith(`${c.city},`) || norm.startsWith(`${c.city} `));
  if (exact) return exact;
  // Substring city match (prefer longest city name to avoid "goa" matching inside longer words)
  const sorted = [...INDIA_CITY_COORDS].sort((a, b) => b.city.length - a.city.length);
  return sorted.find((c) => norm.includes(c.city)) || null;
}

export interface GeoMatchResult {
  match: "exact" | "nearby" | "text" | "none";
  distanceKm: number | null;
}

/**
 * Classifies a listing's location against a user query.
 * - "exact": listing city matches queried city
 * - "nearby": within radiusKm (default 150 km) OR same state when coords missing
 * - "text": non-location query matches name/type/category
 * - "none": faraway unrelated city — MUST be excluded when geo-locked!
 */
export function evaluateGeoMatch(
  query: string,
  itemCityText: string,
  itemNameAndTypeText: string,
  radiusKm = 150
): GeoMatchResult {
  const q = query.trim().toLowerCase();
  if (!q) return { match: "exact", distanceKm: null };

  const cityNorm = itemCityText.trim().toLowerCase();
  const targetCoord = findCityCoord(q);

  if (targetCoord) {
    // 1. Exact city match
    if (cityNorm.includes(targetCoord.city)) {
      return { match: "exact", distanceKm: 0 };
    }
    // 2. Nearby via Haversine distance
    const itemCoord = findCityCoord(cityNorm);
    if (itemCoord) {
      const dist = Math.round(haversineKm(targetCoord.lat, targetCoord.lng, itemCoord.lat, itemCoord.lng));
      if (dist <= radiusKm) {
        return { match: "nearby", distanceKm: dist };
      }
      return { match: "none", distanceKm: dist };
    }
    // 3. Same state fallback when listing city isn't in coordinate map
    if (cityNorm.includes(targetCoord.state)) {
      return { match: "nearby", distanceKm: null };
    }
    // Never leak faraway cities during a city search!
    return { match: "none", distanceKm: null };
  }

  // Non-city text query (e.g., "palace", "catering", "dj", venue name)
  if (cityNorm.includes(q)) return { match: "exact", distanceKm: 0 };
  if (itemNameAndTypeText.toLowerCase().includes(q)) return { match: "text", distanceKm: null };
  return { match: "none", distanceKm: null };
}
