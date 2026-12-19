import path from 'node:path';
import { config } from 'dotenv';

/**
 * Load the repo-root .env no matter which folder the script runs from.
 * (`npm run ingest` runs inside packages/ingest, where a plain `dotenv/config` finds no .env.)
 * Import this FIRST: ES modules run in import order, and other modules read process.env when loaded.
 */
config({ path: path.resolve(import.meta.dirname, '../../../.env'), quiet: true });

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set. Copy .env.example to .env in the repo root.');
}
