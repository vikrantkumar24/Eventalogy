/**
 * Payout Split Guardian (updated 31 Dec 2026 — Eventalogy V2 rules)
 *
 * V2 commercial policy: the vendor receives 100% of the accepted quote.
 * Eventalogy earns a separate flat one-time planning fee billed to the client
 * (see planning_fee_service.ts); nothing is deducted from the vendor payout.
 * The 4 payment plans (80-20, 30-50-20, 50-50, 100% at once) are client
 * instalment timing only and do not change the vendor payout.
 *
 * Explicit overrides are still possible (e.g. legacy negotiated contracts) by
 * passing platformFeeBps as an integer between 0 and 10000 (0%–100%). Missing
 * values default to 0 bps (0% platform margin / 100% vendor pool) with an
 * auditable flag in results.
 */

export const DEFAULT_PLATFORM_MARGIN_BPS = 0; // 0% Eventalogy vendor deduction (V2)
export const DEFAULT_VENDOR_POOL_BPS = 10000; // 100% vendor payout (V2)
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
        description:
          "100% vendor payout by default (0% deduction); Eventalogy earns a separate flat planning fee billed to the client. Explicit platformFeeBps overrides remain supported for legacy contracts.",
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
