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

  try {
    console.log(`Applying schema: ${schemaPath}`);
    await client.query(sql);
    console.log('OK');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
