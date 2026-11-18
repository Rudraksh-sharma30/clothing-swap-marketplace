/**
 * Swap Value Calculator — shared between server (API + seed) and client (live preview).
 *
 * Pure functions only: the calculator config (category base values, brand tiers,
 * condition factors) is passed in, so this file has no I/O and works in Node and
 * in the browser. The config itself comes verbatim from
 * seed-data-clothing-swap-marketplace.json → swapValueCalculatorConfig.
 *
 *   itemValue = categoryBaseValue × brandTierMultiplier × conditionFactor
 *
 * Verdict (difference measured against the HIGHER of the two values):
 *   ≤ 10%        → "Fair Swap"
 *   > 10% – 30%  → "Slightly Unbalanced"
 *   > 30%        → "Unbalanced"
 */

/** Multiplier used when a brand is not listed in any tier (treated as mid-tier). */
export const DEFAULT_BRAND_MULTIPLIER = 1;

/** Normalise a brand name for case/whitespace-insensitive matching. */
const norm = (s) => String(s || '').trim().toLowerCase();

/**
 * Find the tier for a brand.
 * @returns {{ tier: string, multiplier: number }}
 */
export function getBrandTier(brand, config) {
  const target = norm(brand);
  for (const [tier, def] of Object.entries(config.brandTiers || {})) {
    if ((def.brands || []).some((b) => norm(b) === target)) {
      return { tier, multiplier: Number(def.multiplier) };
    }
  }
  return { tier: 'unlisted', multiplier: DEFAULT_BRAND_MULTIPLIER };
}

/**
 * Compute an item's estimated swap value with a full breakdown.
 * @param {{ clothingType: string, brand: string, condition: string }} item
 * @param {object} config swapValueCalculatorConfig
 */
export function computeItemValue(item, config) {
  const base = Number(config.categoryBaseValues?.[item.clothingType] ?? 0);
  const { tier, multiplier } = getBrandTier(item.brand, config);
  const conditionFactor = Number(config.conditionFactors?.[item.condition] ?? 0);
  // Round to whole rupees; avoids float artefacts such as 1439.9999999.
  const value = Math.round(base * multiplier * conditionFactor);
  return {
    value,
    breakdown: { base, brandTier: tier, brandMultiplier: multiplier, conditionFactor },
  };
}

/**
 * Percentage difference between two values relative to the higher one,
 * rounded to one decimal place (e.g. 720 vs 540 → 25.0).
 */
export function percentDifference(a, b) {
  const hi = Math.max(a, b);
  if (hi <= 0) return 0;
  return Math.round((Math.abs(a - b) / hi) * 1000) / 10;
}

/** Map a percentage difference to a verdict label. */
export function getVerdict(diffPercent) {
  if (diffPercent <= 10) return 'Fair Swap';
  if (diffPercent <= 30) return 'Slightly Unbalanced';
  return 'Unbalanced';
}

/**
 * Compare two values and return the difference, verdict and a human-readable detail
 * string in the same format as the seed data ("720 vs 540 = 25.0% difference").
 */
export function compareValues(offeredValue, requestedValue) {
  const differencePercent = percentDifference(offeredValue, requestedValue);
  return {
    offeredValue,
    requestedValue,
    difference: Math.abs(offeredValue - requestedValue),
    differencePercent,
    verdict: getVerdict(differencePercent),
    detail: `${offeredValue} vs ${requestedValue} = ${differencePercent.toFixed(1)}% difference`,
  };
}
