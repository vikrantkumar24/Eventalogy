/**
 * Phase 2 - Clean catalog taxonomy:
 *  - merge legacy/duplicate categories into canonical cat_* documents
 *  - merge duplicate/legacy services into canonical srv_* documents (create srv_hairstyling)
 *  - remove legacy duplicate eventTypes, create canonical et_anniversary
 *  - rewrite categoryIds/serviceIds references across vendors, services, eventTypes, packages
 *
 * Run: node scripts/clean-taxonomy.js [--dry-run]
 */
"use strict";

const path = require("path");
const fs = require("fs");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");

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
const LOG = path.join(OUT_DIR, ".checkpoints", "clean_taxonomy.log");
fs.mkdirSync(path.dirname(LOG), { recursive: true });
function log(m) {
  const line = `[${new Date().toISOString()}] ${m}`;
  console.log(line);
  try { fs.appendFileSync(LOG, line + "\n"); } catch (_) {}
}

const CAT_MERGE = {
  "9TYNzllN2ADviT0rHUsw": "cat_transport",
  "EYl1Quz8sRRmZGcJc94t": "cat_catering",
  "KrWR6fpBGT46WCBhCyi6": "cat_decor",
  "O2bPAyHgrxS9QNjcIfcW": "cat_photography",
  "Ev871W16YQ5GyUwipoG1": "cat_catering",
};
const VENDOR_CAT_FIX = { cat_dj: "cat_av_sound", ...CAT_MERGE };
const SVC_MERGE = {
  "E2uzpbOa8pZlqacn8Ubo": "srv_guest_shuttle",
  "4VNILVC4LInMpS66zJIh": "srv_buffet_catering",
  "IEzekHCSuO75tYUNOVFL": "srv_invitations_gifting",
  "Ux0hisXM4EdRoTMaCvOL": "srv_dj_sound_lighting",
  "7ErStOvm9T5SNEsPr2bX": "srv_buffet_catering",
  "Y8a4FUCyCWov7viWWjnk": "srv_hairstyling",
  "BtaFjyB3J0nAhfxrPcUc": "srv_candid_photo",
  "4iHIH2DwVt5PxffFqHrV": "srv_live_band",
};
const ET_MERGE = {
  JqWOfO0NUwRB6drWhVNB: "et_birthday",
  "3FE1UuzzFjQxRoaCOrqE": "et_corporate_conference",
  L4MscifwBc1czW7Dhwxu: "et_corporate_conference",
  ONt9b8737LnQgHpASy2x: "et_anniversary",
};

function mapServiceIds(ids) {
  if (!Array.isArray(ids)) return ids;
  const out = [];
  for (const id of ids) {
    const mapped = SVC_MERGE[id] || id;
    if (!out.includes(mapped)) out.push(mapped);
  }
  return out;
}
function mapVendorCategories(ids) {
  if (!Array.isArray(ids)) return ids;
  const out = [];
  for (const id of ids) {
    const mapped = VENDOR_CAT_FIX[id] || id;
    if (!out.includes(mapped)) out.push(mapped);
  }
  return out;
}
function arrEq(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);
}

async function main() {
  log(`=== Clean taxonomy ${DRY_RUN ? "(DRY RUN)" : ""} started ===`);
  const now = Timestamp.now();
  const nowIso = new Date().toISOString();
  const writes = [];
  const stats = { categories_merged: 0, services_merged: 0, eventtypes_merged: 0, vendors_updated: 0, services_updated: 0, eventtypes_updated: 0, packages_updated: 0, new_docs: 0 };

  // ---- Categories ----
  const catSnap = await db.collection("categories").get();
  for (const doc of catSnap.docs) {
    const target = CAT_MERGE[doc.id];
    if (target) {
      writes.push({ col: "categories", id: doc.id, data: { active: false, mergedInto: target, cleanedAt: nowIso } });
      stats.categories_merged++;
    } else if (doc.id.startsWith("cat_")) {
      const x = doc.data();
      const patch = {};
      if (x.active !== true) patch.active = true;
      if (!x.type) patch.type = "service";
      if (!x.categoryId) patch.categoryId = doc.id;
      if (Object.keys(patch).length) writes.push({ col: "categories", id: doc.id, data: patch });
    }
  }

  // ---- Services ----
  const svcSnap = await db.collection("services").get();
  const canonicalSvcIds = new Set();
  for (const doc of svcSnap.docs) {
    const x = doc.data();
    const target = SVC_MERGE[doc.id];
    if (target) {
      writes.push({ col: "services", id: doc.id, data: { active: false, mergedInto: target, cleanedAt: nowIso } });
      stats.services_merged++;
    } else if (doc.id.startsWith("srv_")) {
      canonicalSvcIds.add(doc.id);
      const patch = {};
      const mappedCat = CAT_MERGE[x.categoryId] || x.categoryId;
      if (mappedCat && mappedCat !== x.categoryId) patch.categoryId = mappedCat;
      if (x.active !== true) patch.active = true;
      if (Object.keys(patch).length) writes.push({ col: "services", id: doc.id, data: patch });
    }
  }
  // create canonical srv_hairstyling
  const hairSnap = await db.collection("services").doc("srv_hairstyling").get();
  if (!hairSnap.exists) {
    writes.push({
      col: "services",
      id: "srv_hairstyling",
      data: {
        serviceId: "srv_hairstyling",
        name: "Event & Bridal Hairstyling",
        categoryId: "cat_makeup_beauty",
        description: "Professional hairstyling for brides, family members and event guests.",
        pricingModel: "quote",
        images: [],
        active: true,
        createdAt: now,
        cleanedAt: nowIso,
      },
    });
    stats.new_docs++;
  }

  // ---- EventTypes ----
  const etSnap = await db.collection("eventTypes").get();
  for (const doc of etSnap.docs) {
    const x = doc.data();
    const target = ET_MERGE[doc.id];
    if (target) {
      writes.push({ col: "eventTypes", id: doc.id, data: { active: false, mergedInto: target, cleanedAt: nowIso } });
      stats.eventtypes_merged++;
    } else if (doc.id.startsWith("et_")) {
      const patch = {};
      const mapped = mapServiceIds(x.suggestedServiceIds);
      if (x.suggestedServiceIds && !arrEq(mapped, x.suggestedServiceIds)) { patch.suggestedServiceIds = mapped; stats.eventtypes_updated++; }
      if (x.active !== true) patch.active = true;
      if (Object.keys(patch).length) writes.push({ col: "eventTypes", id: doc.id, data: patch });
    }
  }
  if (!etSnap.docs.some((d) => d.id === "et_anniversary")) {
    writes.push({
      col: "eventTypes",
      id: "et_anniversary",
      data: {
        eventTypeId: "et_anniversary",
        name: "Anniversary",
        description: "Milestone anniversaries, renewal celebrations and couple dinners.",
        defaultGuestRange: { min: 50, max: 300 },
        suggestedServiceIds: ["srv_wedding_planning", "srv_buffet_catering", "srv_candid_photo", "srv_mandap_stage_decor", "srv_custom_cakes"],
        active: true,
        createdAt: now,
        cleanedAt: nowIso,
      },
    });
    stats.new_docs++;
  }

  // ---- Vendors: rewrite categoryIds ----
  const vndSnap = await db.collection("vendors").get();
  for (const doc of vndSnap.docs) {
    const x = doc.data();
    const mapped = mapVendorCategories(x.categoryIds);
    if (!arrEq(mapped, x.categoryIds)) {
      writes.push({ col: "vendors", id: doc.id, data: { categoryIds: mapped, cleanedAt: nowIso } });
      stats.vendors_updated++;
    }
  }

  // ---- Packages: rewrite serviceIds (legacy references if any) ----
  const pkgSnap = await db.collection("packages").get();
  for (const doc of pkgSnap.docs) {
    const x = doc.data();
    const mapped = mapServiceIds(x.serviceIds);
    if (!arrEq(mapped, x.serviceIds)) {
      writes.push({ col: "packages", id: doc.id, data: { serviceIds: mapped, cleanedAt: nowIso } });
      stats.packages_updated++;
    }
  }

  log(`Planned writes: ${writes.length} ${JSON.stringify(stats)}`);
  if (!DRY_RUN) {
    let written = 0;
    for (let i = 0; i < writes.length; i += 400) {
      const batch = db.batch();
      for (const w of writes.slice(i, i + 400)) batch.set(db.collection(w.col).doc(w.id), w.data, { merge: true });
      await batch.commit();
      written += Math.min(400, writes.length - i);
      if (written % 4000 < 400 || written === writes.length) log(`[write] ${written}/${writes.length}`);
    }
    log(`Writes complete: ${written}`);
  }

  const summary = { generatedAt: nowIso, dryRun: DRY_RUN, ...stats, writes: writes.length };
  const outName = DRY_RUN ? "clean_taxonomy_dryrun.json" : "clean_taxonomy_summary.json";
  fs.writeFileSync(path.join(OUT_DIR, outName), JSON.stringify(summary, null, 2), "utf8");
  log("=== Clean taxonomy done === " + JSON.stringify(summary));
  process.exit(0);
}

main().catch((e) => { log("[FATAL] " + (e.stack || e)); process.exit(1); });
