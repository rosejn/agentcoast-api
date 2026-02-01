# Local Gemma embeddings (AgentCoast)

AgentCoast stores embeddings in Postgres using `pgvector` with `VECTOR(768)` to match EmbeddingGemma’s default output size.

EmbeddingGemma supports Matryoshka Representation Learning (MRL): you can truncate a 768-d embedding to smaller sizes (512/256/128 etc.) by taking the first N dims and re-normalizing.

AgentCoast can also adapt embeddings if a provider returns a different size:
- If provider dims > target dims: truncate (MRL-style) + re-normalize
- If provider dims < target dims: deterministic random projection + re-normalize

## Configure AgentCoast API to use local embeddings

Set these env vars:

```env
EMBEDDING_PROVIDER=http
EMBEDDING_URL=http://127.0.0.1:7999/v1/embeddings
EMBEDDING_MODEL=google/embeddinggemma-300m
EMBEDDING_DIMS=768
EMBEDDING_PROJECTION_SEED=1337
```

If `EMBEDDING_PROVIDER` is unset, AgentCoast uses a deterministic stub embedding (good for tests).

## Minimal local embedding server

AgentCoast expects an OpenAI-style embeddings payload:

Request:
```json
{ "model": "gemma", "input": "some text" }
```

Response:
```json
{ "data": [ { "embedding": [0.1, 0.2, ...] } ] }
```

### Implementation options

- `llama.cpp` server with embeddings enabled
- a small wrapper service around `llama.cpp` / `llamafile`
- (later) a dedicated Gemma embedding model if we adopt one

Note: Gemma model downloads may require accepting a license / gated access on Hugging Face.
