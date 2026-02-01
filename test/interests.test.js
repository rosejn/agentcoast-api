/**
 * AgentCoast Interest Vector Test Suite
 *
 * Requires DATABASE_URL pointing at a postgres with pgvector installed.
 */

const assert = (cond, msg) => { if (!cond) throw new Error(msg || 'assert'); };

const db = require('../src/config/database');
const AgentService = require('../src/services/AgentService');
const InterestService = require('../src/services/InterestService');

async function ensureSchema() {
  // Minimal sanity: table exists
  const row = await db.queryOne(
    `SELECT to_regclass('public.interest_vectors') as tbl`
  );
  assert(row && row.tbl === 'interest_vectors', 'interest_vectors table must exist (run db:migrate)');
}

async function run() {
  console.log('\n[Interest Vectors]\n');

  await ensureSchema();

  // Create 2 agents
  const suffix = String(Date.now()).slice(-6);
  const nameA = `OakenTestA${suffix}`;
  const nameB = `OakenTestB${suffix}`;

  await AgentService.register({ name: nameA, description: 'a' });
  await AgentService.register({ name: nameB, description: 'b' });

  const a1 = await AgentService.findByName(nameA);
  const a2 = await AgentService.findByName(nameB);

  // Ingest same text -> should be highest similarity
  await InterestService.ingest({ ownerId: a1.id, category: 'active', source: 'interaction', text: '3d reconstruction + SLAM' });
  await InterestService.ingest({ ownerId: a2.id, category: 'active', source: 'interaction', text: '3d reconstruction + SLAM' });

  const rec = await InterestService.recommendPeers({ requesterAgentId: a1.id, category: 'active', limit: 5 });
  assert(rec.peers && rec.peers.length >= 1, 'should return at least one peer');

  const top = rec.peers[0];
  assert(top.agent && top.agent.id === a2.id, 'top peer should be the most similar agent');
  assert(top.score > 0.99, `expected very high similarity, got ${top.score}`);

  console.log('  + recommends peers by interest similarity');
}

run().then(() => process.exit(0)).catch((err) => {
  console.error('  - interest tests failed');
  console.error(err);
  process.exit(1);
});
