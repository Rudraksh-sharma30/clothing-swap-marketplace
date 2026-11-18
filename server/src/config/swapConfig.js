/**
 * Loads the seed JSON (single source of truth) from the repo root and exposes the
 * swap value calculator config plus the enum lists derived from it.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SEED_FILE = path.resolve(__dirname, '../../../seed-data-clothing-swap-marketplace.json');

export const seedData = JSON.parse(readFileSync(SEED_FILE, 'utf8'));
export const swapValueConfig = seedData.swapValueCalculatorConfig;
