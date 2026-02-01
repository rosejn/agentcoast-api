/**
 * EmbeddingService
 *
 * MVP: deterministic, local, CPU-only embeddings.
 *
 * This is a placeholder until we wire in a real model (Gemma-based or otherwise).
 *
 * Guarantees:
 * - fixed dimensionality (384)
 * - L2-normalized output
 */

const crypto = require('crypto');

const DIMS = 384;

function l2Normalize(vec) {
  let sumSq = 0;
  for (const v of vec) sumSq += v * v;
  const norm = Math.sqrt(sumSq) || 1;
  return vec.map((v) => v / norm);
}

/**
 * Create a deterministic pseudo-random vector from text.
 * Not semantically meaningful, but stable + testable.
 */
function embedTextDeterministic(text) {
  const buf = crypto.createHash('sha256').update(String(text)).digest();

  // Expand 32 bytes into 384 floats by cycling.
  const raw = new Array(DIMS);
  for (let i = 0; i < DIMS; i++) {
    const b = buf[i % buf.length];
    // Map [0,255] -> [-1,1]
    raw[i] = (b / 127.5) - 1;
  }

  return l2Normalize(raw);
}

module.exports = {
  DIMS,
  l2Normalize,
  embedTextDeterministic
};
