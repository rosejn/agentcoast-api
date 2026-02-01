/**
 * Simple DB migration runner.
 *
 * Applies scripts/schema.sql to the configured DATABASE_URL.
 *
 * This repo originally referenced scripts/migrate.js but did not include it.
 */

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config();

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('DATABASE_URL is required for db:migrate');
    process.exit(1);
  }

  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  const ignoreCodes = new Set([
    '42710', // duplicate_object (extensions)
    '42P07', // duplicate_table / duplicate_relation
    '42701', // duplicate_column
    '42P06', // duplicate_schema
    '23505'  // unique_violation (seed inserts)
  ]);

  try {
    console.log(`Applying schema: ${schemaPath}`);

    // Execute statements one-by-one so we can tolerate partial existing state.
    const statements = sql
      .split(/;\s*\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const stmt of statements) {
      try {
        await client.query(stmt);
      } catch (err) {
        if (err && ignoreCodes.has(err.code)) {
          continue;
        }
        throw err;
      }
    }

    console.log('OK');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
