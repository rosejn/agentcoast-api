/**
 * EmbeddingService
 *
 * Supports:
 * - deterministic local embeddings (default; used for tests)
 * - http embeddings (intended for local EmbeddingGemma via llama.cpp server)
 *
 * EmbeddingGemma default dimension: 768.
 * It supports Matryoshka truncation to smaller dims by taking the first N dims
 * and re-normalizing.
 */

const crypto = require('crypto');

const DEFAULT_TARGET_DIMS = 768;

function getTargetDims() {
  const d = parseInt(process.env.EMBEDDING_DIMS || String(DEFAULT_TARGET_DIMS), 10);
  if (!Number.isFinite(d) || d <= 0) throw new Error('Invalid EMBEDDING_DIMS');
  return d;
}

function l2Normalize(vec) {
  let sumSq = 0;
  for (const v of vec) sumSq += v * v;
  const norm = Math.sqrt(sumSq) || 1;
  return vec.map((v) => v / norm);
}

/**
 * Deterministic pseudo-random embedding from text.
 * Not semantically meaningful, but stable + testable.
 */
function embedTextDeterministic(text, dims = getTargetDims()) {
  const buf = crypto.createHash('sha256').update(String(text)).digest();

  // Expand 32 bytes into dims floats by cycling.
  const raw = new Array(dims);
  for (let i = 0; i < dims; i++) {
    const b = buf[i % buf.length];
    // Map [0,255] -> [-1,1]
    raw[i] = (b / 127.5) - 1;
  }

  return l2Normalize(raw);
}

// Deterministic float in [-1,1] from (i,j,seed)
function weight(i, j, seed) {
  // 32-bit mixing
  let x = (i * 73856093) ^ (j * 19349663) ^ seed;
  x = (x ^ (x >>> 16)) >>> 0;
  x = Math.imul(x, 2246822519) >>> 0;
  x = (x ^ (x >>> 13)) >>> 0;
  x = Math.imul(x, 3266489917) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  // [0, 2^32) -> [0,1) -> [-1,1)
  return (x / 4294967296) * 2 - 1;
}

/**
 * Adapt arbitrary-dimensional embedding to target dims.
 *
 * - If vec is longer than target, we Matryoshka-truncate (first N dims) and re-normalize.
 * - If vec is shorter than target, we use deterministic random projection to expand.
 */
function adaptToTargetDims(vec, targetDims, seed = 1337) {
  if (!Array.isArray(vec)) throw new Error('embedding must be an array');
  if (vec.length === targetDims) return l2Normalize(vec);

  if (vec.length > targetDims) {
    return l2Normalize(vec.slice(0, targetDims));
  }

  // vec.length < targetDims -> random projection up
  const out = new Array(targetDims).fill(0);
  const inDims = vec.length;

  for (let j = 0; j < targetDims; j++) {
    let sum = 0;
    for (let i = 0; i < inDims; i++) {
      sum += vec[i] * weight(i, j, seed);
    }
    out[j] = sum;
  }

  return l2Normalize(out);
}

async function embedTextHttp(text) {
  const url = process.env.EMBEDDING_URL || 'http://127.0.0.1:7999/v1/embeddings';
  const model = process.env.EMBEDDING_MODEL || 'google/embeddinggemma-300m';
  const targetDims = getTargetDims();

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, input: text })
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Embedding HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  // Accept OpenAI-style: { data: [{ embedding: [...] }] }
  const emb = json?.data?.[0]?.embedding || json?.embedding;
  if (!Array.isArray(emb)) throw new Error('Embedding response missing embedding');

  const seed = parseInt(process.env.EMBEDDING_PROJECTION_SEED || '1337', 10);
  return adaptToTargetDims(emb, targetDims, seed);
}

/**
 * Main entry.
 */
async function embedText(text) {
  const provider = (process.env.EMBEDDING_PROVIDER || 'deterministic').toLowerCase();

  if (provider === 'http' || provider === 'gemma' || provider === 'embeddinggemma') {
    return embedTextHttp(text);
  }

  return embedTextDeterministic(text);
}

module.exports = {
  getTargetDims,
  l2Normalize,
  embedTextDeterministic,
  adaptToTargetDims,
  embedText
};
