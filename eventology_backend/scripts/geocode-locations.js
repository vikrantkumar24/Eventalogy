/**
 * Phase 1 - Step A: Geocode & heal the `locations` collection.
 *
 * - Geocodes every location with OpenStreetMap Nominatim (1.1s/request, checkpointed/resumable)
 * - Fills latitude/longitude (replaces 0,0 placeholders)
 * - Fixes state names when missing or a city/district name was stored in `state`
 * - Fills pincode when Nominatim returns one
 *
 * Run: node scripts/geocode-locations.js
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

const CKPT_DIR = path.join(__dirname, "..", "data_audit", ".checkpoints");
const OUT_DIR = path.join(__dirname, "..", "data_audit");
fs.mkdirSync(CKPT_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
const CKPT_FILE = path.join(CKPT_DIR, "locations_geo_v2.jsonl");
const PROGRESS = path.join(CKPT_DIR, "locations_geo_v2.progress.log");

function log(m) {
  const line = `[${new Date().toISOString()}] ${m}`;
  console.log(line);
  try { fs.appendFileSync(PROGRESS, line + "\n"); } catch (_) {}
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z]+/g, " ").trim();
const titleCase = (s) => String(s || "").trim().replace(/\w\S*/g, (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());

const INVALID_STATE_VALUES = new Set([
  "", "india", "delhi ncr", "ncr", "unknown", "na", "n a",
]);

function loadCkpt() {
  const map = new Map();
  if (!fs.existsSync(CKPT_FILE)) return map;
  for (const line of fs.readFileSync(CKPT_FILE, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try { const o = JSON.parse(line); map.set(o.k, o); } catch (_) {}
  }
  return map;
}

let lastReq = 0;
async function geocode(query) {
  const wait = 1100 - (Date.now() - lastReq);
  if (wait > 0) await sleep(wait);
  lastReq = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&q=${encodeURIComponent(query)}`;
  try {
    const r = await fetch(url, {
      headers: { "User-Agent": "EventalogyDataAudit/1.0 (info.eventalogyint@gmail.com)", "Accept-Language": "en" },
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) return { ok: false, error: `http_${r.status}` };
    const arr = await r.json();
    if (!Array.isArray(arr) || !arr.length) return { ok: false, error: "not_found" };
    const top = arr[0];
    const a = top.address || {};
    const state = a.state || a.state_district || a.province || "";
    return {
      ok: true,
      lat: Number(top.lat),
      lon: Number(top.lon),
      displayName: top.display_name || "",
      state: titleCase(state),
      stateRaw: state,
      country: a.country || "",
      postcode: a.postcode || "",
      city: a.city || a.town || a.village || a.municipality || a.county || "",
    };
  } catch (e) {
    return { ok: false, error: e?.name === "TimeoutError" ? "timeout" : String(e?.message || e).slice(0, 100) };
  }
}

function buildQuery(loc) {
  const city = String(loc.city || "").trim();
  const stateRaw = String(loc.state || "").trim();
  const country = String(loc.country || "India").trim() || "India";
  const stateNorm = norm(stateRaw);
  const cityNorm = norm(city);
  const stateLooksInvalid = INVALID_STATE_VALUES.has(stateNorm) || stateNorm === cityNorm;
  // "Delhi NCR" style values don't geocode as a state
  const parts = [city];
  if (!stateLooksInvalid && stateRaw) parts.push(stateRaw);
  parts.push(country);
  return parts.filter(Boolean).join(", ");
}

async function main() {
  log("=== Geocode locations started ===");
  const snap = await db.collection("locations").get();
  const locs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  log(`Loaded ${locs.length} locations`);

  const ckpt = loadCkpt();
  const pending = [];
  const seen = new Set();
  for (const loc of locs) {
    const city = String(loc.city || "").trim();
    const country = String(loc.country || "India").trim() || "India";
    const key = `${norm(city)}|${norm(loc.state || "")}|${norm(country)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!ckpt.has(key)) pending.push({ key, query: buildQuery(loc), city, country });
  }
  log(`Unique city keys: ${seen.size}, already geocoded: ${ckpt.size}, remaining: ${pending.length} (~${Math.round((pending.length * 1100) / 1000)}s)`);

  let n = 0;
  for (const item of pending) {
    const res = await geocode(item.query);
    const rec = { k: item.key, query: item.query, ...res };
    fs.appendFileSync(CKPT_FILE, JSON.stringify(rec) + "\n");
    ckpt.set(item.key, rec);
    n++;
    if (n % 25 === 0 || n === pending.length) log(`[geocode] ${n}/${pending.length} (${ckpt.size}/${seen.size})`);
  }

  // Apply updates to locations
  const nowIso = new Date().toISOString();
  const updates = [];
  const changeStats = { total: locs.length, latlon_set: 0, state_fixed: 0, pincode_set: 0, still_missing_coords: 0 };
  for (const loc of locs) {
    const city = String(loc.city || "").trim();
    const country = String(loc.country || "India").trim() || "India";
    const key = `${norm(city)}|${norm(loc.state || "")}|${norm(country)}`;
    const g = ckpt.get(key);
    const patch = {};

    const oldState = String(loc.state || "").trim();
    const oldStateNorm = norm(oldState);
    const cityNorm = norm(city);
    const stateIsBad = INVALID_STATE_VALUES.has(oldStateNorm) || oldStateNorm === cityNorm;

    if (g && g.ok) {
      if (Number.isFinite(g.lat) && Number.isFinite(g.lon) && g.lat !== 0 && g.lon !== 0) {
        if (loc.latitude !== g.lat || loc.longitude !== g.lon) {
          patch.latitude = g.lat;
          patch.longitude = g.lon;
          changeStats.latlon_set++;
        }
      }
      if (g.state && (stateIsBad || oldStateNorm !== norm(g.state))) {
        // Only replace when existing state is invalid/empty, OR differs from geocoder's resolved state
        if (stateIsBad || oldStateNorm !== norm(g.state)) {
          patch.state = g.state;
          changeStats.state_fixed++;
        }
      }
      if (g.postcode && !String(loc.pincode || "").trim()) {
        const pc = String(g.postcode).trim();
        if ((country === "India" && /^\d{6}$/.test(pc)) || (country !== "India" && pc.length >= 4)) {
          patch.pincode = pc;
          changeStats.pincode_set++;
        }
      }
    }
    if (patch.latitude === undefined && (!loc.latitude || !loc.longitude)) changeStats.still_missing_coords++;

    if (Object.keys(patch).length) {
      patch.geoVerified = true;
      patch.geoSource = "nominatim";
      patch.enrichedAt = nowIso;
      updates.push({ ref: db.collection("locations").doc(loc.id), data: patch });
    }
  }

  log(`Location docs needing update: ${updates.length} (latlon=${changeStats.latlon_set}, state=${changeStats.state_fixed}, pincode=${changeStats.pincode_set}, still_missing_coords=${changeStats.still_missing_coords})`);

  let written = 0;
  for (let i = 0; i < updates.length; i += 400) {
    const batch = db.batch();
    for (const u of updates.slice(i, i + 400)) batch.set(u.ref, u.data, { merge: true });
    await batch.commit();
    written += Math.min(400, updates.length - i);
    if (written % 400 < 400 || written === updates.length) log(`[write] ${written}/${updates.length}`);
  }

  const summary = {
    generatedAt: nowIso,
    ...changeStats,
    updated: updates.length,
    geocoded_keys: ckpt.size,
  };
  fs.writeFileSync(path.join(OUT_DIR, "locations_geocode_summary.json"), JSON.stringify(summary, null, 2), "utf8");
  fs.writeFileSync(path.join(OUT_DIR, "..", "data_audit", "locations_geocode_summary.json"), JSON.stringify(summary, null, 2), "utf8");
  log("=== Geocode locations done === " + JSON.stringify(summary));
  process.exit(0);
}

main().catch((e) => { log("[FATAL] " + (e.stack || e)); process.exit(1); });
