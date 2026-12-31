/**
 * Stud 80/20 Margin Guardian (first implementation — 31 Dec 2026)
 *
 * Default commercial policy: 80% of the customer price/quote goes to the vendor
 * pool and 20% is retained as Eventalogy platform margin.
 *
 * Explicit overrides are still possible (e.g. negotiated contracts) by passing
 * platformFeeBps as an integer between 0 and 10000 (0%–100%). Missing values
 * default to 2000 bps (20%) with an auditable flag in results.
 */

export const DEFAULT_PLATFORM_MARGIN_BPS = 2000; // 20% Eventalogy margin
export const DEFAULT_VENDOR_POOL_BPS = 8000; // 80% vendor pool
export const TOTAL_BPS = 10000;

export type MarginPolicySource = "default" | "explicit_override";

export interface MarginPolicy {
  platformFeeBps: number;
  vendorPoolBps: number;
  defaultApplied: boolean;
  overrideUsed: boolean;
  source: MarginPolicySource;
  /** Human-readable split label, e.g. "80/20". */
  splitLabel: string;
}

export interface MarginBreakdown {
  grossAmountPaise: number;
  vendorPoolPaise: number;
  platformMarginPaise: number;
  platformFeeBps: number;
  vendorPoolBps: number;
  defaultApplied: boolean;
  overrideUsed: boolean;
  source: MarginPolicySource;
}

const INVALID_PLATFORM_FEE_MESSAGE =
  "Platform fee basis points (platformFeeBps) must be an integer between 0 and 10000 (0% - 100%).";

function formatSplitLabel(platformFeeBps: number): string {
  const vendorPct = (TOTAL_BPS - platformFeeBps) / 100;
  const marginPct = platformFeeBps / 100;
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2))));
  return `${fmt(vendorPct)}/${fmt(marginPct)}`;
}

export class MarginGuardianService {
  /**
   * Resolve the effective platform margin policy. Missing/empty values use the
   * canonical 20% platform margin (80% vendor pool). Explicit values are
   * validated and marked as overrides.
   */
  static resolvePolicy(platformFeeBps?: unknown): MarginPolicy {
    const isMissing =
      platformFeeBps === undefined || platformFeeBps === null || platformFeeBps === "";

    let resolvedBps: number;
    let overrideUsed: boolean;

    if (isMissing) {
      resolvedBps = DEFAULT_PLATFORM_MARGIN_BPS;
      overrideUsed = false;
    } else {
      if (
        typeof platformFeeBps !== "number" ||
        !Number.isInteger(platformFeeBps) ||
        platformFeeBps < 0 ||
        platformFeeBps > TOTAL_BPS
      ) {
        throw new Error(INVALID_PLATFORM_FEE_MESSAGE);
      }
      resolvedBps = platformFeeBps;
      overrideUsed = true;
    }

    return {
      platformFeeBps: resolvedBps,
      vendorPoolBps: TOTAL_BPS - resolvedBps,
      defaultApplied: !overrideUsed,
      overrideUsed,
      source: overrideUsed ? "explicit_override" : "default",
      splitLabel: formatSplitLabel(resolvedBps),
    };
  }

  /**
   * Compute the 80/20 split for a gross customer amount in paise.
   * Margin is rounded to the nearest paise and the vendor pool receives the
   * exact remainder so the two parts always sum to the gross amount.
   */
  static computeMargin(grossAmountPaise: number, platformFeeBps?: unknown): MarginBreakdown {
    if (
      typeof grossAmountPaise !== "number" ||
      !Number.isFinite(grossAmountPaise) ||
      !Number.isInteger(grossAmountPaise) ||
      grossAmountPaise < 0
    ) {
      throw new Error("Gross amount must be a non-negative integer in paise.");
    }
    const policy = this.resolvePolicy(platformFeeBps);
    const platformMarginPaise = Math.round(
      (grossAmountPaise * policy.platformFeeBps) / TOTAL_BPS
    );
    const vendorPoolPaise = grossAmountPaise - platformMarginPaise;
    return {
      grossAmountPaise,
      vendorPoolPaise,
      platformMarginPaise,
      platformFeeBps: policy.platformFeeBps,
      vendorPoolBps: policy.vendorPoolBps,
      defaultApplied: policy.defaultApplied,
      overrideUsed: policy.overrideUsed,
      source: policy.source,
    };
  }

  static getPolicyMetadata() {
    return {
      defaults: {
        platformFeeBps: DEFAULT_PLATFORM_MARGIN_BPS,
        vendorPoolBps: DEFAULT_VENDOR_POOL_BPS,
        splitLabel: formatSplitLabel(DEFAULT_PLATFORM_MARGIN_BPS),
        description: "80% vendor pool / 20% Eventalogy margin by default; explicit platformFeeBps overrides are allowed.",
      },
      bounds: { minBps: 0, maxBps: TOTAL_BPS, integerOnly: true },
    };
  }
}

export function resolveMarginPolicy(platformFeeBps?: unknown): MarginPolicy {
  return MarginGuardianService.resolvePolicy(platformFeeBps);
}

export function computeMarginBreakdown(
  grossAmountPaise: number,
  platformFeeBps?: unknown
): MarginBreakdown {
  return MarginGuardianService.computeMargin(grossAmountPaise, platformFeeBps);
}
