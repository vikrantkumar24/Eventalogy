/**
 * Phase 2 - Address pincode enrichment (background, checkpointed).
 * For active venues/vendors missing pincode but having an address, geocodes the
 * address via OpenStreetMap Nominatim (1.1s/request) and fills pincode when a
 * valid 6-digit Indian postcode is returned.
 *
 * Run: node scripts/enrich-address-pincodes.js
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
if (!credPath || !fs.existsSync(credPath)) { console.error("[FATAL] Missing credentials"); process.exit(1); }
initializeApp({ credential: cert(JSON.parse(fs.readFileSync(credPath, "utf8"))) });
const db = getFirestore("user-data");

const OUT_DIR = path.join(__dirname, "..", "data_audit");
const CKPT_DIR = path.join(OUT_DIR, ".checkpoints");
fs.mkdirSync(CKPT_DIR, { recursive: true });
const CKPT_FILE = path.join(CKPT_DIR, "address_pincode_geo.jsonl");
const LOG = path.join(CKPT_DIR, "address_pincode_geo.progress.log");

function log(m) {
  const line = `[${new Date().toISOString()}] ${m}`;
  console.log(line);
  try { fs.appendFileSync(LOG, line + "\n"); } catch (_) {}
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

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
async function geocodeAddress(query) {
  const wait = 1100 - (Date.now() - lastReq);
  if (wait > 0) await sleep(wait);
  lastReq = Date.now();
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&q=${encodeURIComponent(query)}`, {
      headers: { "User-Agent": "EventalogyDataAudit/1.0 (info.eventalogyint@gmail.com)", "Accept-Language": "en" },
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) return { k: query, ok: false, error: `http_${r.status}` };
    const arr = await r.json();
    if (!Array.isArray(arr) || !arr.length) return { k: query, ok: false, error: "not_found" };
    const a = arr[0].address || {};
    return {
      k: query, ok: true,
      postcode: a.postcode || "",
      country: a.country || "",
      state: a.state || "",
      city: a.city || a.town || a.village || "",
      lat: Number(arr[0].lat), lon: Number(arr[0].lon),
    };
  } catch (e) {
    return { k: query, ok: false, error: e?.name === "TimeoutError" ? "timeout" : String(e?.message || e).slice(0, 100) };
  }
}

async function main() {
  log("=== Address pincode enrichment started ===");
  const ckpt = loadCkpt();
  const targets = [];
  for (const col of ["venues", "vendors"]) {
    const snap = await db.collection(col).get();
    for (const d of snap.docs) {
      const x = d.data();
      if (String(x.status || "").toLowerCase() !== "active") continue;
      if (x.duplicateOf) continue;
      if (String(x.pincode || "").trim()) continue;
      const address = String(x.address || "").trim();
      if (address.length < 12) continue;
      const city = String(x.city || "").trim();
      // Build query: address + city + India (dedupe whitespace)
      let q = address;
      if (city && !norm(address).includes(norm(city))) q = `${address}, ${city}`;
      if (!/india/i.test(q)) q = `${q}, India`;
      q = q.replace(/\s+/g, " ").slice(0, 250);
      const key = norm(q);
      if (!ckpt.has(key)) targets.push({ col, id: d.id, key, query: q, city });
      if (targets.length <= 3) continue;
    }
  }
  // include all targets (the loop above pushes all; keep memory fine ~6k)
  log(`Targets pending: ${targets.length} (address cache ${ckpt.size})`);
  const pending = targets;

  let processed = 0, filled = 0;
  let writeBatch = [];
  const nowIso = () => new Date().toISOString();
  async function flush() {
    if (!writeBatch.length) return;
    for (let i = 0; i < writeBatch.length; i += 300) {
      const b = db.batch();
      for (const w of writeBatch.slice(i, i + 300)) b.set(db.collection(w.col).doc(w.id), w.patch, { merge: true });
      await b.commit();
    }
    writeBatch = [];
  }

  for (const t of pending) {
    if (ckpt.has(t.key)) {
      // Already geocoded (possibly from an earlier run or shared with an earlier record) -> apply cached result
      const cached = ckpt.get(t.key);
      if (cached && cached.ok && /^\d{6}$/.test(String(cached.postcode || "").trim()) && /india/i.test(String(cached.country || ""))) {
        writeBatch.push({ col: t.col, id: t.id, patch: { pincode: String(cached.postcode).trim(), pincodeSource: "nominatim_address", enrichedAt: nowIso() } });
        filled++;
        if (writeBatch.length >= 200) await flush();
      }
      continue;
    }
    const res = await geocodeAddress(t.query);
    // re-key by actual query string used (cache keyed on normalized query), store
    res.k = t.key;
    ckpt.set(t.key, res);
    fs.appendFileSync(CKPT_FILE, JSON.stringify(res) + "\n");
    processed++;
    if (res.ok && /^\d{6}$/.test(String(res.postcode).trim()) && /india/i.test(String(res.country || "")) && /^\d{6}$/.test(String(res.postcode).trim())) {
      writeBatch.push({ col: t.col, id: t.id, patch: { pincode: String(res.postcode).trim(), pincodeSource: "nominatim_address", enrichedAt: nowIso() } });
      filled++;
    }
    if (writeBatch.length >= 200) { await flush(); }
    if (processed % 100 === 0 || processed === pending.length) {
      log(`[address-geo] ${processed}/${pending.length} filled=${filled} cache=${ckpt.size}`);
    }
  }
  await flush();
  const summary = { generatedAt: new Date().toISOString(), targets: pending.length, processed, filled, cacheSize: ckpt.size };
  fs.writeFileSync(path.join(OUT_DIR, "address_pincode_summary.json"), JSON.stringify(summary, null, 2), "utf8");
  fs.copyFileSync(path.join(OUT_DIR, "address_pincode_summary.json"), path.join(OUT_DIR, "..", "data_audit", "address_pincode_summary.json"));
  log("=== Address pincode enrichment done === " + JSON.stringify(summary));
  process.exit(0);
}

main().catch((e) => { log("[FATAL] " + (e.stack || e)); process.exit(1); });
