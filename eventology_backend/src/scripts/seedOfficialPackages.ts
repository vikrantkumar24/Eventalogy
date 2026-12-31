/**
 * Safe idempotent seed for the 3 curated official Eventalogy plan packages:
 *   plan-essential   (Essential,   From ₹49,000)
 *   plan-celebration (Celebration, From ₹1,49,000)
 *   plan-corporate   (Corporate,   From ₹2,25,000)
 *
 * Default mode is a dry run (no Firestore reads/writes). Pass --apply to write
 * the three packages/{packageId} documents. Existing createdAt is preserved.
 */
import { Timestamp } from "firebase-admin/firestore";
import { db } from "../config/firebase";
import { OFFICIAL_PACKAGES, officialPackageToDoc } from "../services/official_packages";

export async function seedOfficialPackages(options: { apply: boolean }): Promise<void> {
  const now = Timestamp.now();
  for (const definition of OFFICIAL_PACKAGES) {
    const doc = officialPackageToDoc(definition);
    console.log(
      `${options.apply ? "[apply]" : "[dry-run]"} packages/${definition.packageId} ` +
        `${definition.name} · ₹${definition.price} · ${definition.budgetTier} (${definition.budgetRangeLabel})`
    );
    if (!options.apply) continue;

    const ref = db.collection("packages").doc(definition.packageId);
    const existing = await ref.get();
    const createdAt = existing.exists
      ? existing.data()?.createdAt ?? now
      : now;
    await ref.set({
      ...doc,
      createdAt,
      updatedAt: now,
    });
  }

  if (!options.apply) {
    console.log("Dry run only — no Firestore writes. Re-run with --apply to seed packages.");
  } else {
    console.log(`Seeded ${OFFICIAL_PACKAGES.length} official packages into packages collection.`);
  }
}

if (require.main === module) {
  const args = new Set(process.argv.slice(2));
  const apply = args.has("--apply") && !args.has("--dry-run");
  seedOfficialPackages({ apply })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Official packages seed failed:", err);
      process.exit(1);
    });
}
