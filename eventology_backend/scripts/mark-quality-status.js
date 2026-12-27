/**
 * Marks catalog quality so complete profiles surface first and partial profiles
 * are treated as low-priority/unverified in AI tools and public API.
 *
 * Complete (venues): name, city, address(>10 chars), 6-digit pincode, valid phone,
 *   >=1 image, sourceUrl, capacity>0
 * Complete (vendors): businessName, city, address(>10 chars), 6-digit pincode,
 *   valid phone, >=1 portfolio image, categoryIds, sourceUrl
 *
 * Writes profileComplete / qualityStatus / missingFields on active docs
 * (complete docs are written first; stops safely on write quota errors).
 * Report CSV: data_audit/quality_status_report.csv
 *
 * Run: node scripts/mark-quality-status.js [--dry-run]
 */
"use strict";

const path = require("path");
const fs = require("fs");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

const DRY_RUN = process.argv.includes("--dry-run");
const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!credPath || !fs.existsSync(credPath)) { console.error("[FATAL] Missing credentials"); process.exit(1); }
initializeApp({ credential: cert(JSON.parse(fs.readFileSync(credPath, "utf8"))) });
const db = getFirestore("user-data");
const OUT_DIR = path.join(__dirname, "..", "data_audit");
fs.mkdirSync(OUT_DIR, { recursive: true });
const LOG = path.join(OUT_DIR, ".checkpoints", "quality_status.log");
fs.mkdirSync(path.dirname(LOG), { recursive: true });
function log(m) { const l = `[${new Date().toISOString()}] ${m}`; console.log(l); try { fs.appendFileSync(LOG, l + "\n"); } catch (_) {} }

function validPhone(p) {
  let d = String(p || "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d);
}

function evaluate(col, x) {
  const isVenue = col === "venues";
  const name = isVenue ? x.name : x.businessName;
  const phone = isVenue ? x.contactPhone : x.phone;
  const images = isVenue ? x.images : x.portfolioImages;
  const checks = {
    name: !!String(name || "").trim(),
    city: !!String(x.city || "").trim(),
    address: String(x.address || "").trim().length > 10,
    pincode: /^\d{6}$/.test(String(x.pincode || "").trim()),
    phone: validPhone(phone),
    images: Array.isArray(images) && images.length > 0,
    sourceUrl: !!String(x.sourceUrl || "").trim(),
  };
  if (isVenue) checks.capacity = Number(x.capacity) > 0;
  else checks.categoryIds = Array.isArray(x.categoryIds) && x.categoryIds.length > 0;
  const missing = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
  return { complete: missing.length === 0, missing };
}

function csvEsc(v) { const s = v === undefined || v === null ? "" : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }

async function main() {
  log(`=== Quality status ${DRY_RUN ? "(DRY RUN)" : ""} started ===`);
  const nowIso = new Date().toISOString();
  const completeWrites = [], partialWrites = [], reportRows = [];
  const stats = { venues: {}, vendors: {} };

  for (const col of ["venues", "vendors"]) {
    const snap = await db.collection(col).get();
    const isVenue = col === "venues";
    const s = { total: snap.size, active: 0, complete: 0, partial: 0, inactive: 0 };
    for (const d of snap.docs) {
      const x = d.data();
      const active = String(x.status || "").toLowerCase() === "active" && !x.duplicateOf;
      if (!active) { s.inactive++; continue; }
      s.active++;
      const { complete, missing } = evaluate(col, x);
      if (complete) s.complete++; else s.partial++;
      const patch = {
        profileComplete: complete,
        qualityStatus: complete ? "complete" : "partial",
        missingFields: missing,
        qualityCheckedAt: nowIso,
      };
      if (complete) completeWrites.push({ col, id: d.id, patch });
      else partialWrites.push({ col, id: d.id, patch });
      reportRows.push({
        collection: col, id: d.id, name: isVenue ? x.name : x.businessName, city: x.city || "",
        qualityStatus: patch.qualityStatus, missingFields: missing.join(";"), source: x.source || "",
        hasPhone: validPhone(isVenue ? x.contactPhone : x.phone) ? "yes" : "no",
        hasPincode: checksPincode(x) ? "yes" : "no",
      });
    }
    stats[col] = s;
    log(`[${col}] total=${s.total} active=${s.active} complete=${s.complete} partial=${s.partial} inactive=${s.inactive}`);
  }

  // report CSV
  const headers = ["collection", "id", "name", "city", "qualityStatus", "missingFields", "source", "hasPhone", "hasPincode"];
  const csv = "\ufeff" + [headers.join(","), ...reportRows.map((r) => headers.map((h) => csvEsc(r[h])).join(","))].join("\r\n") + "\r\n";
  fs.writeFileSync(path.join(OUT_DIR, "quality_status_report.csv"), csv, "utf8");

  const summary = { generatedAt: nowIso, dryRun: DRY_RUN, criteria: { venues: "name, city, address>10, pincode, valid phone, >=1 image, sourceUrl, capacity>0", vendors: "businessName, city, address>10, pincode, valid phone, >=1 image, categoryIds, sourceUrl" }, ...stats };
  fs.writeFileSync(path.join(OUT_DIR, "quality_status_summary.json"), JSON.stringify(summary, null, 2), "utf8");

  if (!DRY_RUN) {
    let written = 0;
    const allWrites = [...completeWrites, ...partialWrites];
    try {
      for (let i = 0; i < allWrites.length; i += 300) {
        const batch = db.batch();
        for (const w of allWrites.slice(i, i + 300)) batch.set(db.collection(w.col).doc(w.id), w.patch, { merge: true });
        await batch.commit();
        written += Math.min(300, allWrites.length - i);
        if (written % 3000 < 300 || written === allWrites.length) log(`[write] ${written}/${allWrites.length}`);
      }
      summary.written = written;
    } catch (e) {
      log(`[WRITE STOP] after ${written} writes: ${e.message || e}`);
      summary.written = written;
      summary.writeError = e.message || String(e);
      // complete docs were written first (unless error before finishing them)
    }
    fs.writeFileSync(path.join(OUT_DIR, "quality_status_summary.json"), JSON.stringify(summary, null, 2), "utf8");
  }

  log("=== Quality status done === " + JSON.stringify({ venues: stats.venues, vendors: stats.vendors, written: summary.written }));
  process.exit(0);
}

function checksPincode(x) { return /^\d{6}$/.test(String(x.pincode || "").trim()); }

main().catch((e) => { log("[FATAL] " + (e.stack || e)); process.exit(1); });
