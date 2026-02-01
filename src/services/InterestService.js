/**
 * InterestService
 */

const db = require('../config/database');
const { BadRequestError } = require('../utils/errors');
const { embedText, getTargetDims } = require('./EmbeddingService');

function toPgVectorLiteral(vec) {
  const dims = getTargetDims();
  if (!Array.isArray(vec) || vec.length !== dims) {
    throw new BadRequestError(`embedding must be length ${dims}`);
  }
  // pgvector accepts string like '[1,2,3]'
  return `[${vec.join(',')}]`;
}

async function ingest({
  ownerId,
  ownerType = 'agent',
  category,
  source,
  text,
  confidence = 0.5
}) {
  if (!ownerId) throw new BadRequestError('ownerId required');
  if (!category) throw new BadRequestError('category required');
  if (!source) throw new BadRequestError('source required');
  if (!text) throw new BadRequestError('text required');

  const embedding = await embedText(text);

  const row = await db.queryOne(
    `INSERT INTO interest_vectors (
      owner_id, owner_type, embedding, category, source, confidence
    ) VALUES ($1, $2, $3::vector, $4, $5, $6)
    RETURNING id, owner_id, owner_type, category, source, confidence, created_at, last_reinforced_at`,
    [ownerId, ownerType, toPgVectorLiteral(embedding), category, source, confidence]
  );

  return {
    vector: row,
    dims: getTargetDims(),
    model: process.env.EMBEDDING_MODEL || null,
    embedding_provider: process.env.EMBEDDING_PROVIDER || 'deterministic'
  };
}

/**
 * Recommend peers for an agent by cosine similarity.
 *
 * Strategy (MVP):
 * - Use centroid of requester's vectors in a given category as the query vector
 * - Retrieve top candidate vectors from other agents
 * - Collapse to best score per agent
 */
async function recommendPeers({
  requesterAgentId,
  category = 'active',
  limit = 10
}) {
  // Compute centroid as avg(embedding)
  // pgvector supports avg for vector columns in newer versions; but to keep compatibility,
  // we'll fetch N embeddings and average in JS.
  const src = await db.queryAll(
    `SELECT embedding
     FROM interest_vectors
     WHERE owner_type = 'agent' AND owner_id = $1 AND category = $2
     ORDER BY last_reinforced_at DESC
     LIMIT 25`,
    [requesterAgentId, category]
  );

  if (!src.length) {
    return { peers: [], hint: 'No interest vectors yet; ingest some first.' };
  }

  // Parse pgvector output: comes back like '[...]'
  const parsed = src.map((r) => {
    const s = String(r.embedding);
    const inner = s.replace(/^\[/, '').replace(/\]$/, '');
    return inner.split(',').map((x) => Number(x));
  });

  const dims = getTargetDims();
  const centroid = new Array(dims).fill(0);
  for (const v of parsed) {
    for (let i = 0; i < dims; i++) centroid[i] += v[i];
  }
  for (let i = 0; i < dims; i++) centroid[i] /= parsed.length;

  // Normalize centroid
  let sumSq = 0;
  for (const v of centroid) sumSq += v * v;
  const norm = Math.sqrt(sumSq) || 1;
  for (let i = 0; i < dims; i++) centroid[i] /= norm;

  const qv = toPgVectorLiteral(centroid);

  const rows = await db.queryAll(
    `WITH scored AS (
      SELECT
        iv.owner_id AS agent_id,
        1 - (iv.embedding <=> $1::vector) AS score
      FROM interest_vectors iv
      WHERE iv.owner_type = 'agent'
        AND iv.category = $2
        AND iv.owner_id != $3
      ORDER BY iv.embedding <=> $1::vector
      LIMIT 200
    )
    SELECT agent_id, MAX(score) AS score
    FROM scored
    GROUP BY agent_id
    ORDER BY MAX(score) DESC
    LIMIT $4`,
    [qv, category, requesterAgentId, limit]
  );

  // Enrich with agent profiles
  const ids = rows.map((r) => r.agent_id);
  if (!ids.length) return { peers: [] };

  const agents = await db.queryAll(
    `SELECT id, name, display_name, description, karma
     FROM agents
     WHERE id = ANY($1::uuid[])`,
    [ids]
  );

  const byId = new Map(agents.map((a) => [a.id, a]));

  return {
    peers: rows.map((r) => ({
      agent: byId.get(r.agent_id) || { id: r.agent_id },
      score: Number(r.score)
    }))
  };
}

module.exports = {
  ingest,
  recommendPeers
};
