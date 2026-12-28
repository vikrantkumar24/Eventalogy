/**
 * Phase 2 - complete remaining locations:
 *  - retry geocoding for locations still missing coordinates/state (alternate queries)
 *  - fix known bad state/country values
 *  - fill missing location pincodes from India Post API (api.postalpincode.in)
 *
 * Run: node scripts/complete-locations.js
 */
"use strict";

const path = require("path");
const fs = require("fs");
const dns = require("dns");
try { dns.setDefaultResultOrder("ipv4first"); } catch (_) {}
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!credPath || !fs.existsSync(credPath)) {
  console.error("[FATAL] Missing credentials:", credPath);
  process.exit(1);
}
initializeApp({ credential: cert(JSON.parse(fs.readFileSync(credPath, "utf8"))) });
const db = getFirestore("user-data");

const OUT_DIR = path.join(__dirname, "..", "data_audit");
const CKPT_DIR = path.join(OUT_DIR, ".checkpoints");
fs.mkdirSync(CKPT_DIR, { recursive: true });
const LOG = path.join(CKPT_DIR, "complete_locations.log");
function log(m) {
  const line = `[${new Date().toISOString()}] ${m}`;
  console.log(line);
  try { fs.appendFileSync(LOG, line + "\n"); } catch (_) {}
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Curated fixes for known wrong / unresolved records
const MANUAL_LOCATIONS = {
  loc_dandeli: { city: "Dandeli", state: "Karnataka", country: "India", latitude: 15.2367, longitude: 74.62, pincode: "581325" },
  loc_naukuchiatal: { city: "Naukuchiatal", state: "Uttarakhand", country: "India", latitude: 29.3194, longitude: 79.5846, pincode: "263136" },
  loc_hooghly: { state: "West Bengal" },
  loc_naldehra: { state: "Himachal Pradesh", latitude: 31.105, longitude: 77.245 },
  loc_nelliampathi: { state: "Kerala", latitude: 10.525, longitude: 76.684 },
  loc_bangkok: { country: "Thailand", state: "Bangkok" },
  loc_lang_co: { country: "Vietnam", state: "Da Nang" },
  loc_singapore: { country: "Singapore", state: "Singapore" },
  loc_doha: { country: "Qatar", state: "Doha" },
  loc_dhulikhel: { country: "Nepal", state: "Bagmati Province" },
  loc_nepalgunj: { country: "Nepal", state: "Lumbini Province" },
  loc_phuket: { country: "Thailand", state: "Phuket" },
};

let lastReq = 0;
async function throttledFetch(url) {
  const wait = 1100 - (Date.now() - lastReq);
  if (wait > 0) await sleep(wait);
  lastReq = Date.now();
  return fetch(url, {
    headers: { "User-Agent": "EventalogyDataAudit/1.0 (info.eventalogyint@gmail.com)", "Accept-Language": "en" },
    signal: AbortSignal.timeout(15000),
  });
}

async function nominatim(query) {
  try {
    const r = await throttledFetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&q=${encodeURIComponent(query)}`);
    if (!r.ok) return null;
    const arr = await r.json();
    if (!Array.isArray(arr) || !arr.length) return null;
    const a = arr[0].address || {};
    return {
      lat: Number(arr[0].lat), lon: Number(arr[0].lon),
      state: a.state || a.state_district || a.province || "",
      country: a.country || "",
      postcode: a.postcode || "",
      displayName: arr[0].display_name || "",
    };
  } catch (_) { return null; }
}

async function indiaPostPincode(city, state) {
  try {
    const r = await fetch(`https://api.postalpincode.in/postoffice/${encodeURIComponent(city)}`, {
      headers: { "User-Agent": "EventalogyDataAudit/1.0" }, signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) return "";
    const j = await r.json();
    const block = Array.isArray(j) ? j[0] : null;
    if (!block || block.Status !== "Success" || !Array.isArray(block.PostOffice)) return "";
    const cityN = norm(city);
    const stateN = norm(state);
    const matches = block.PostOffice.filter((po) => {
      const d = norm(po.District), n = norm(po.Name), s = norm(po.State);
      const cityOk = d === cityN || n === cityN || d.includes(cityN) || n.includes(cityN);
      const stateOk = !stateN || s === stateN || s.includes(stateN) || stateN.includes(s);
      return cityOk && stateOk && /^\d{6}$/.test(String(po.Pincode || "").trim());
    });
    if (!matches.length) return "";
    // Prefer exact Name/District match, then Head Post Office, else first
    matches.sort((a, b) => {
      const score = (p) => (norm(p.Name) === cityN ? 4 : 0) + (norm(p.District) === cityN ? 2 : 0) + (/head post office/i.test(p.Name) ? 1 : 0);
      return score(b) - score(a);
    });
    return String(matches[0].Pincode).trim();
  } catch (_) { return ""; }
}

async function main() {
  log("=== Complete locations started ===");
  const snap = await db.collection("locations").get();
  const locs = snap.docs.map((d) => ({ docId: d.id, ...d.data() }));
  const nowIso = new Date().toISOString();
  const updates = [];
  const stats = { total: locs.length, manual_fixed: 0, coords_found: 0, pincode_filled: 0, pincode_gap_remaining: 0, coords_remaining: 0, state_fixed: 0 };
  const unresolved = [];

  // 1) manual fixes + retry missing coords
  for (const loc of locs) {
    const id = loc.locationId || loc.docId;
    const patch = {};
    const manual = MANUAL_LOCATIONS[id];
    if (manual) {
      for (const [k, v] of Object.entries(manual)) {
        if (loc[k] !== v) patch[k] = v;
      }
    }
    if (!loc.latitude || !loc.longitude) {
      const country = patch.country || loc.country || "India";
      const state = patch.state || loc.state || "";
      const queries = [
        [loc.city, state, country].filter(Boolean).join(", "),
        [loc.city, country].filter(Boolean).join(", "),
        [loc.city, "India"].filter(Boolean).join(", "),
      ].filter((q, i, a) => q && a.indexOf(q) === i);
      let found = null;
      for (const q of queries) {
        found = await nominatim(q);
        if (found && Number.isFinite(found.lat) && found.lat !== 0) break;
      }
      if (found && Number.isFinite(found.lat) && found.lat !== 0) {
        patch.latitude = found.lat;
        patch.longitude = found.lon;
        stats.coords_found++;
        if (found.state && (!patch.state && (!loc.state || norm(loc.state) === norm(loc.city)))) {
          patch.state = found.state;
          stats.state_fixed++;
        }
        if (found.country && patch.country === undefined && (!loc.country || norm(loc.country) === "india") && norm(found.country) !== "india") {
          patch.country = found.country;
        }
        if (found.postcode && !String(loc.pincode || "").trim() && /^\d{6}$/.test(found.postcode)) {
          patch.pincode = found.postcode;
          stats.pincode_filled++;
        }
      } else {
        unresolved.push({ id, city: loc.city, state: loc.state, country: loc.country, active: loc.active });
      }
    }
    if (Object.keys(patch).length) {
      patch.enrichedAt = nowIso;
      updates.push({ docId: loc.docId, patch, city: patch.city || loc.city, state: patch.state || loc.state, country: patch.country || loc.country, pincode: patch.pincode || loc.pincode });
      stats.manual_fixed++;
    }
  }

  // 2) India Post pincode fill for Indian locations still missing pincode
  const pincodeTargets = locs.filter((loc) => {
    const has = updates.find((u) => u.docId === loc.docId && u.patch.pincode);
    if (has) return false;
    if (String(loc.pincode || "").trim()) return false;
    const country = String(loc.country || "India").trim().toLowerCase();
    return !country || country === "india";
  });
  log(`Pincode lookup targets (India): ${pincodeTargets.length}`);
  let pCount = 0;
  for (const loc of pincodeTargets) {
    const pc = await indiaPostPincode(loc.city, loc.state);
    pCount++;
    if (pc) {
      const existing = updates.find((u) => u.docId === loc.docId);
      if (existing) existing.patch.pincode = pc;
      else updates.push({ docId: loc.docId, patch: { pincode: pc, enrichedAt: nowIso } });
      stats.pincode_filled++;
    }
    if (pCount % 50 === 0 || pCount === pincodeTargets.length) log(`[indiapost] ${pCount}/${pincodeTargets.length} filled=${stats.pincode_filled}`);
  }

  // 3) write updates
  let written = 0;
  for (let i = 0; i < updates.length; i += 400) {
    const batch = db.batch();
    for (const u of updates.slice(i, i + 400)) batch.set(db.collection("locations").doc(u.docId), u.patch, { merge: true });
    await batch.commit();
    written += Math.min(400, updates.length - i);
    if (written % 400 < 400 || written === updates.length) log(`[write] ${written}/${updates.length}`);
  }

  // final stats
  const after = await db.collection("locations").get();
  const docs = after.docs.map((d) => d.data());
  stats.coords_remaining = docs.filter((x) => !x.latitude || !x.longitude).length;
  stats.pincode_gap_remaining = docs.filter((x) => !String(x.pincode || "").trim()).length;
  stats.docs_updated = updates.length;
  const summary = { generatedAt: nowIso, ...stats, unresolvedCoords: unresolved };
  fs.writeFileSync(path.join(OUT_DIR, "complete_locations_summary.json"), JSON.stringify(summary, null, 2), "utf8");
  fs.copyFileSync(path.join(OUT_DIR, "complete_locations_summary.json"), path.join(OUT_DIR, "..", "data_audit", "complete_locations_summary.json"));
  log("=== Complete locations done === " + JSON.stringify({ ...stats, unresolvedCoords: unresolved.length }));
  process.exit(0);
}

main().catch((e) => { log("[FATAL] " + (e.stack || e)); process.exit(1); });
