/**
 * Phase 1 - Step B: Backfill denormalized catalog fields on venues & vendors
 * from their canonical `locations` document.
 *
 * - city: fill only when missing, from location.city
 * - state: fill only when missing, from location.state
 * - pincode: fill only when missing and a valid 6-digit pincode exists in the record's own address
 * - launchRegion: set from location.launchRegion (null when outside launch regions)
 *
 * Run: node scripts/backfill-catalog-fields.js [--dry-run]
 */
"use strict";

const path = require("path");
const fs = require("fs");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

const DRY_RUN = process.argv.includes("--dry-run");
const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!credPath || !fs.existsSync(credPath)) {
  console.error("[FATAL] Missing credentials:", credPath);
  process.exit(1);
}
initializeApp({ credential: cert(JSON.parse(fs.readFileSync(credPath, "utf8"))) });
const db = getFirestore("user-data");

const OUT_DIR = path.join(__dirname, "..", "data_audit");
fs.mkdirSync(OUT_DIR, { recursive: true });
const LOG = path.join(OUT_DIR, ".checkpoints", "backfill_catalog.progress.log");
fs.mkdirSync(path.dirname(LOG), { recursive: true });
function log(m) {
  const line = `[${new Date().toISOString()}] ${m}`;
  console.log(line);
  try { fs.appendFileSync(LOG, line + "\n"); } catch (_) {}
}

function extractPincode(address) {
  const m = String(address || "").match(/\b([1-9]\d{5})\b/);
  return m ? m[1] : "";
}

async function processCollection(colName, locMap, stats) {
  const snap = await db.collection(colName).get();
  const updates = [];
  const nowIso = new Date().toISOString();
  for (const doc of snap.docs) {
    const x = doc.data();
    const loc = locMap.get(String(x.locationId || ""));
    const patch = {};

    if (!String(x.city || "").trim() && loc && loc.city) {
      patch.city = loc.city;
      stats.city_filled++;
    }
    if (!String(x.state || "").trim() && loc && loc.state) {
      patch.state = loc.state;
      stats.state_filled++;
    }
    if (!String(x.pincode || "").trim()) {
      const pc = extractPincode(x.address);
      if (pc) { patch.pincode = pc; stats.pincode_filled++; }
    }
    const region = loc ? (loc.launchRegion || null) : (x.launchRegion ?? null);
    if (region !== undefined && x.launchRegion !== region) {
      patch.launchRegion = region;
      stats.launchRegion_filled++;
    }
    if (Object.keys(patch).length) {
      patch.enrichedAt = nowIso;
      updates.push({ ref: db.collection(colName).doc(doc.id), data: patch });
      stats.docs_updated++;
    }
  }
  log(`[${colName}] total=${snap.size} docs_to_update=${updates.length}`);

  if (!DRY_RUN && updates.length) {
    let written = 0;
    for (let i = 0; i < updates.length; i += 400) {
      const batch = db.batch();
      for (const u of updates.slice(i, i + 400)) batch.set(u.ref, u.data, { merge: true });
      await batch.commit();
      written += Math.min(400, updates.length - i);
      if (written % 4000 < 400 || written === updates.length) log(`[${colName}] written ${written}/${updates.length}`);
    }
  }
  return updates.length;
}

async function main() {
  log(`=== Backfill catalog fields ${DRY_RUN ? "(DRY RUN)" : ""} started ===`);
  const locSnap = await db.collection("locations").get();
  const locMap = new Map();
  locSnap.docs.forEach((d) => locMap.set(d.data().locationId || d.id, { id: d.id, ...d.data() }));
  log(`Loaded ${locMap.size} locations`);

  const stats = {
    venues: { total: 0, docs_updated: 0, city_filled: 0, state_filled: 0, pincode_filled: 0, launchRegion_filled: 0 },
    vendors: { total: 0, docs_updated: 0, city_filled: 0, state_filled: 0, pincode_filled: 0, launchRegion_filled: 0 },
  };
  await processCollection("venues", locMap, stats.venues);
  await processCollection("vendors", locMap, stats.vendors);

  const summary = { generatedAt: new Date().toISOString(), dryRun: DRY_RUN, ...stats };
  const outName = DRY_RUN ? "backfill_catalog_dryrun.json" : "backfill_catalog_summary.json";
  fs.writeFileSync(path.join(OUT_DIR, outName), JSON.stringify(summary, null, 2), "utf8");
  log("=== Backfill done === " + JSON.stringify(summary));
  process.exit(0);
}

main().catch((e) => { log("[FATAL] " + (e.stack || e)); process.exit(1); });
