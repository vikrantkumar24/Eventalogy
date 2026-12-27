/**
 * Phase 2 - Deduplicate & deactivate dead catalog records (reversible).
 *
 * - Deactivates active records whose source URL is dead (source_not_found / source_name_mismatch from audit CSV)
 * - Finds duplicate active venues/vendors by:
 *     same phone -> same normalized name+city -> same source URL
 *   Keeps the most complete record, sets duplicates to status "inactive" with duplicateOf/duplicateReason
 *
 * Run: node scripts/dedupe-catalog.js [--dry-run]
 */
"use strict";

const path = require("path");
const fs = require("fs");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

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
const LOG = path.join(OUT_DIR, ".checkpoints", "dedupe_catalog.log");
fs.mkdirSync(path.dirname(LOG), { recursive: true });
function log(m) {
  const line = `[${new Date().toISOString()}] ${m}`;
  console.log(line);
  try { fs.appendFileSync(LOG, line + "\n"); } catch (_) {}
}

function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function normPhone(p) {
  let d = String(p || "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : "";
}
function parseCsvLine(line) {
  const out = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur); return out;
}
function loadAuditDead() {
  const dead = { venues: new Map(), vendors: new Map() }; // id -> reason
  for (const [col, file] of [["venues", "venues_audit.csv"], ["vendors", "vendors_audit.csv"]]) {
    const p = path.join(OUT_DIR, file);
    if (!fs.existsSync(p)) { log(`audit csv missing: ${p}`); continue; }
    const lines = fs.readFileSync(p, "utf8").replace(/^\ufeff/, "").split(/\r?\n/).filter(Boolean);
    const hdr = parseCsvLine(lines[0]);
    const idxId = hdr.indexOf("record_id"), idxIssues = hdr.indexOf("issues");
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const id = cols[idxId], issues = cols[idxIssues] || "";
      if (issues.includes("source_not_found")) dead[col].set(id, "dead_source_url_404");
      else if (issues.includes("source_name_mismatch")) dead[col].set(id, "source_name_mismatch");
    }
  }
  return dead;
}
function scoreRecord(x, col) {
  const images = col === "venues" ? x.images : x.portfolioImages;
  const phone = col === "venues" ? x.contactPhone : x.phone;
  const phoneN = normPhone(phone);
  let score = 0;
  if (phoneN) score += 25;
  if (Array.isArray(images) && images.length) score += 10 + Math.min(images.length, 6);
  if (String(x.description || "").length > 80) score += 5;
  if (String(x.address || "").length > 20) score += 5;
  if (String(x.pincode || "").trim()) score += 4;
  if (String(x.state || "").trim()) score += 2;
  if (x.verified === true) score += 10;
  if (String(x.sourceUrl || "").trim()) score += 3;
  if (typeof x.createdAt?.seconds === "number") score += 1;
  return score;
}
function cmpKeeper(a, b) {
  if (b.score !== a.score) return b.score - a.score;
  const ta = a.x.createdAt?.seconds || 0, tb = b.x.createdAt?.seconds || 0;
  if (ta !== tb) return ta - tb;
  return String(a.id).localeCompare(String(b.id));
}

async function processCollection(col) {
  const snap = await db.collection(col).get();
  const docs = snap.docs.map((d) => ({ id: d.id, x: d.data() }));
  const active = docs.filter((d) => String(d.x.status || "").toLowerCase() !== "inactive" && !d.x.duplicateOf);
  const marked = new Map(); // id -> {keeperId, reason}
  const stats = { total: docs.length, active_before: active.length, dead_deactivated: 0, duplicates_deactivated: 0, shared_phones_removed: 0, kept_active_after: 0 };
  const report = [];

  // 0) shared/platform phone cleanup: a number appearing on > 2 records in the collection
  const phoneField = col === "venues" ? "contactPhone" : "phone";
  const phoneCount = new Map();
  for (const d of docs) {
    const p = normPhone(d.x[phoneField]);
    if (p) phoneCount.set(p, (phoneCount.get(p) || 0) + 1);
  }
  const sharedPhones = new Set([...phoneCount.entries()].filter(([, n]) => n > 2).map(([p]) => p));
  const sharedPhoneDocs = docs.filter((d) => sharedPhones.has(normPhone(d.x[phoneField])));
  stats.shared_phones_removed = sharedPhoneDocs.length;
  if (!DRY_RUN && sharedPhoneDocs.length) {
    const nowIso = new Date().toISOString();
    for (let i = 0; i < sharedPhoneDocs.length; i += 400) {
      const batch = db.batch();
      for (const d of sharedPhoneDocs.slice(i, i + 400)) {
        batch.set(db.collection(col).doc(d.id), { [phoneField]: FieldValue.delete(), sharedPhoneRemoved: true, cleanedAt: nowIso }, { merge: true });
      }
      await batch.commit();
    }
    log(`[${col}] removed shared/platform phone from ${sharedPhoneDocs.length} docs (${sharedPhones.size} shared numbers)`);
  }

  // 1) dead source records from old audit
  const dead = loadAuditDead()[col];
  for (const d of active) {
    if (dead.has(d.id)) {
      marked.set(d.id, { keeperId: null, reason: dead.get(d.id) });
      report.push({ collection: col, duplicate_id: d.id, keeper_id: "", reason: dead.get(d.id), name: col === "venues" ? d.x.name : d.x.businessName, city: d.x.city || "", phone: col === "venues" ? d.x.contactPhone || "" : d.x.phone || "", source: d.x.source || "" });
    }
  }
  const deadIds = new Set(marked.keys());

  // 2) duplicate groups
  const candidates = active.filter((d) => !deadIds.has(d.id)).map((d) => ({ ...d, score: scoreRecord(d.x, col) }));
  const groupBy = (keyFn) => {
    const m = new Map();
    for (const d of candidates) {
      if (marked.has(d.id)) continue;
      const k = keyFn(d.x);
      if (!k) continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(d);
    }
    return m;
  };

  const processGroups = (map, reason) => {
    for (const [key, group] of map.entries()) {
      const live = group.filter((d) => !marked.has(d.id));
      if (live.length < 2) continue;
      // Never collapse records carrying two different valid phone numbers (likely different businesses)
      if (reason === "duplicate_name_city") {
        const distinctPhones = new Set(live.map((d) => normPhone(col === "venues" ? d.x.contactPhone : d.x.phone)).filter(Boolean));
        if (distinctPhones.size > 1) continue;
      }
      live.sort(cmpKeeper);
      const keeper = live[0];
      for (const dup of live.slice(1)) {
        marked.set(dup.id, { keeperId: keeper.id, reason });
        report.push({ collection: col, duplicate_id: dup.id, keeper_id: keeper.id, reason, name: col === "venues" ? dup.x.name : dup.x.businessName, city: dup.x.city || "", phone: col === "venues" ? dup.x.contactPhone || "" : dup.x.phone || "", source: dup.x.source || "" });
      }
    }
  };

  // Phone duplicates (only valid non-shared phones)
  processGroups(groupBy((x) => {
    const p = normPhone(col === "venues" ? x.contactPhone : x.phone);
    return p && !sharedPhones.has(p) ? p : "";
  }), "duplicate_phone");
  // Name + city duplicates
  processGroups(groupBy((x) => {
    const name = col === "venues" ? x.name : x.businessName;
    const city = x.city || "";
    const n = norm(name), c = norm(city);
    if (!n || !c || n.length < 3) return "";
    return `${n}|${c}`;
  }), "duplicate_name_city");
  // Same source URL
  processGroups(groupBy((x) => String(x.sourceUrl || "").trim().replace(/\/$/, "")), "duplicate_source_url");

  stats.dead_deactivated = report.filter((r) => r.reason.startsWith("dead_source") || r.reason === "source_name_mismatch").length;
  stats.duplicates_deactivated = report.length - stats.dead_deactivated;
  stats.kept_active_after = active.length - report.length;

  if (!DRY_RUN && marked.size) {
    const entries = [...marked.entries()];
    const nowIso = new Date().toISOString();
    let written = 0;
    for (let i = 0; i < entries.length; i += 400) {
      const batch = db.batch();
      for (const [id, info] of entries.slice(i, i + 400)) {
        batch.set(db.collection(col).doc(id), {
          status: "inactive",
          deactivationReason: info.reason,
          ...(info.keeperId ? { duplicateOf: info.keeperId } : {}),
          dedupedAt: nowIso,
        }, { merge: true });
      }
      await batch.commit();
      written += Math.min(400, entries.length - i);
    }
    log(`[${col}] updated ${written} docs`);
  }
  log(`[${col}] total=${stats.total} activeBefore=${stats.active_before} dead=${stats.dead_deactivated} duplicates=${stats.duplicates_deactivated} activeAfter=${stats.kept_active_after}`);
  return { stats, report };
}

async function main() {
  log(`=== Dedupe catalog ${DRY_RUN ? "(DRY RUN)" : ""} started ===`);
  const venues = await processCollection("venues");
  const vendors = await processCollection("vendors");
  const allReports = [...venues.report, ...vendors.report];
  // write report CSV
  const headers = ["collection", "duplicate_id", "keeper_id", "reason", "name", "city", "phone", "source"];
  const esc = (v) => { const s = v === undefined || v === null ? "" : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = "\ufeff" + [headers.join(","), ...allReports.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\r\n") + "\r\n";
  fs.writeFileSync(path.join(OUT_DIR, "dedupe_report.csv"), csv, "utf8");
  const summary = { generatedAt: new Date().toISOString(), dryRun: DRY_RUN, venues: venues.stats, vendors: vendors.stats, totalDeactivated: venues.report.length + vendors.report.length };
  const outName = DRY_RUN ? "dedupe_dryrun.json" : "dedupe_summary.json";
  fs.writeFileSync(path.join(OUT_DIR, outName), JSON.stringify(summary, null, 2), "utf8");
  log("=== Dedupe done === " + JSON.stringify(summary));
  process.exit(0);
}

main().catch((e) => { log("[FATAL] " + (e.stack || e)); process.exit(1); });
