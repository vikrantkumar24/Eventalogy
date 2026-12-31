/**
 * V2 database changes (Eventalogy):
 *  1) Add missing active canonical categories (and matching canonical services)
 *  2) Write config/planning_fees one-time tier planning fee config
 *
 * Safe + idempotent. Dry-run by default; pass --apply to write Firestore.
 *
 * Run:
 *   node scripts/apply_v2_database_changes.js
 *   node scripts/apply_v2_database_changes.js --apply
 */
"use strict";

const path = require("path");
const fs = require("fs");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");

const APPLY = process.argv.includes("--apply");
const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!credPath || !fs.existsSync(credPath)) {
  console.error("[FATAL] Missing credentials:", credPath);
  process.exit(1);
}
initializeApp({ credential: cert(JSON.parse(fs.readFileSync(credPath, "utf8"))) });
const db = getFirestore("user-data");

// Mirror the canonical active categories schema: categoryId, name, description, type, active, createdAt
const CATEGORY_DEFS = [
  {
    id: "cat_legal_licensing",
    name: "Legal & Licensing",
    description: "Event permissions, licenses, and legal compliance support for events.",
    service: {
      id: "srv_legal_licensing",
      name: "Event Licensing & Legal Compliance",
      description: "Municipal, police, music and liquor permissions and event legal compliance support.",
    },
  },
  {
    id: "cat_digital_marketing",
    name: "Digital Marketing",
    description: "Event promotion, social media campaigns, and paid digital advertising.",
    service: {
      id: "srv_digital_marketing",
      name: "Event Digital Marketing & Promotions",
      description: "Event promotion, social media campaigns, and paid digital advertising.",
    },
  },
  {
    id: "cat_props_costumes",
    name: "Props & Costumes",
    description: "Stage props, theme props, and costume rentals for events and performances.",
    service: {
      id: "srv_props_costumes",
      name: "Event Props & Costume Rentals",
      description: "Stage props, theme props, and costume rentals for events and performances.",
    },
  },
  {
    id: "cat_sfx_fireworks",
    name: "SFX & Fireworks",
    description: "Cold pyro, confetti, smoke effects, and firework displays for events.",
    service: {
      id: "srv_sfx_fireworks",
      name: "Special Effects & Fireworks",
      description: "Cold pyro, confetti, smoke effects, and firework displays for events.",
    },
  },
];

function buildPlanningFeesConfig(now) {
  return {
    currency: "INR",
    oneTime: true,
    feeType: "one_time_planning_fee",
    tiers: {
      tier_1: {
        label: "Tier 1",
        rangeLabel: "Under ₹2,00,000",
        minBudget: 0,
        maxBudget: 199999,
        boundary: "less_than_200000",
        fee: 4999,
        threeDMode: "none",
      },
      tier_2: {
        label: "Tier 2",
        rangeLabel: "₹2,00,000 – ₹5,00,000",
        minBudget: 200000,
        maxBudget: 500000,
        boundary: "200000_to_500000_inclusive",
        fee: 9999,
        threeDMode: "optional",
      },
      tier_3: {
        label: "Tier 3",
        rangeLabel: "Above ₹5,00,000",
        minBudget: 500001,
        maxBudget: null,
        boundary: "greater_than_500000",
        fee: 19999,
        threeDMode: "included",
      },
    },
    tierOrder: ["tier_1", "tier_2", "tier_3"],
    updatedAt: now,
  };
}

async function getCategoryStats() {
  const snap = await db.collection("categories").get();
  const active = snap.docs.filter((d) => d.data().active === true);
  return { total: snap.size, active: active.length, activeIds: active.map((d) => d.id).sort() };
}
async function getServiceStats() {
  const snap = await db.collection("services").get();
  const active = snap.docs.filter((d) => d.data().active === true);
  return { total: snap.size, active: active.length, activeIds: active.map((d) => d.id).sort() };
}

async function main() {
  console.log(`=== V2 database changes ${APPLY ? "([APPLY])" : "(DRY RUN - pass --apply to write)"} ===`);
  const beforeCats = await getCategoryStats();
  const beforeSvcs = await getServiceStats();
  const beforeConfig = await db.collection("config").doc("planning_fees").get();
  console.log(`BEFORE categories: total=${beforeCats.total} active=${beforeCats.active}`);
  console.log(`BEFORE services:   total=${beforeSvcs.total} active=${beforeSvcs.active}`);
  console.log(`BEFORE config/planning_fees exists=${beforeConfig.exists}`);

  const now = Timestamp.now();
  const categoryWrites = [];
  const serviceWrites = [];

  for (const def of CATEGORY_DEFS) {
    const ref = db.collection("categories").doc(def.id);
    const snap = await ref.get();
    if (!snap.exists) {
      categoryWrites.push({
        ref,
        data: {
          categoryId: def.id,
          name: def.name,
          description: def.description,
          type: "service",
          active: true,
          createdAt: now,
        },
      });
    } else {
      console.log(`[skip] categories/${def.id} already exists (active=${snap.data().active === true})`);
    }
  }

  // Every active service category has a canonical srv_* service; mirror the same safe schema
  for (const def of CATEGORY_DEFS) {
    const s = def.service;
    const ref = db.collection("services").doc(s.id);
    const snap = await ref.get();
    if (!snap.exists) {
      serviceWrites.push({
        ref,
        data: {
          serviceId: s.id,
          name: s.name,
          categoryId: def.id,
          description: s.description,
          pricingModel: "quote",
          images: [],
          active: true,
          createdAt: now,
        },
      });
    } else {
      console.log(`[skip] services/${s.id} already exists (active=${snap.data().active === true})`);
    }
  }

  const feeConfig = buildPlanningFeesConfig(now);
  console.log("PLANNED categories to create:", categoryWrites.map((w) => w.ref.id));
  console.log("PLANNED services to create:", serviceWrites.map((w) => w.ref.id));
  console.log("PLANNED config/planning_fees:", JSON.stringify(feeConfig));

  if (APPLY) {
    const batch = db.batch();
    for (const w of categoryWrites) batch.set(w.ref, w.data);
    for (const w of serviceWrites) batch.set(w.ref, w.data);
    batch.set(db.collection("config").doc("planning_fees"), feeConfig, { merge: true });
    await batch.commit();
    console.log("Applied batch commit.");
  }

  // Read back & print after counts
  const afterCats = APPLY ? await getCategoryStats() : beforeCats;
  const afterSvcs = APPLY ? await getServiceStats() : beforeSvcs;
  const afterConfig = APPLY ? await db.collection("config").doc("planning_fees").get() : beforeConfig;
  console.log(`AFTER categories:  total=${afterCats.total} active=${afterCats.active}`);
  console.log(`AFTER services:    total=${afterSvcs.total} active=${afterSvcs.active}`);
  console.log(`AFTER config/planning_fees exists=${afterConfig.exists}`);
  if (afterConfig.exists) {
    const c = afterConfig.data();
    console.log("VERIFY config/planning_fees:", JSON.stringify({
      currency: c.currency,
      oneTime: c.oneTime,
      feeType: c.feeType,
      tiers: Object.fromEntries(Object.entries(c.tiers || {}).map(([k, v]) => [k, { label: v.label, rangeLabel: v.rangeLabel, minBudget: v.minBudget, maxBudget: v.maxBudget, fee: v.fee, threeDMode: v.threeDMode }])),
      tierOrder: c.tierOrder,
      updatedAt: c.updatedAt && typeof c.updatedAt.toDate === "function" ? c.updatedAt.toDate().toISOString() : c.updatedAt,
    }));
  }
  for (const def of CATEGORY_DEFS) {
    const d = await db.collection("categories").doc(def.id).get();
    console.log(`VERIFY categories/${def.id}: exists=${d.exists}`, d.exists ? JSON.stringify({ categoryId: d.data().categoryId, name: d.data().name, type: d.data().type, active: d.data().active }) : "");
    const s = def.service;
    const sd = await db.collection("services").doc(s.id).get();
    console.log(`VERIFY services/${s.id}: exists=${sd.exists}`, sd.exists ? JSON.stringify({ serviceId: sd.data().serviceId, name: sd.data().name, categoryId: sd.data().categoryId, pricingModel: sd.data().pricingModel, active: sd.data().active }) : "");
  }
  process.exit(0);
}

main().catch((e) => { console.error("[FATAL]", e); process.exit(1); });
