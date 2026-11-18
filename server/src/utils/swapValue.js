/**
 * Server-side wrapper around the shared calculator, pre-bound to the config
 * loaded from the seed JSON.
 */
import { computeItemValue, compareValues } from '../../../shared/swapValue.js';
import { swapValueConfig } from '../config/swapConfig.js';

export const valueOf = (item) => computeItemValue(item, swapValueConfig);

/** Compare two listing documents → values, % difference and verdict. */
export function compareListings(offered, requested) {
  return compareValues(offered.estimatedSwapValue, requested.estimatedSwapValue);
}

export { swapValueConfig };
