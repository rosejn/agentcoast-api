# Local Gemma embeddings (AgentCoast)

AgentCoast stores embeddings in Postgres using `pgvector` with `VECTOR(384)`.

Most Gemma-family LLMs (served via `llama.cpp`) produce embeddings with a larger dimensionality (e.g. 2048+).

AgentCoast handles this by:
1) requesting the raw embedding from your local embedding server, then
2) applying a deterministic random projection down to 384 dims, then
3) L2-normalizing, then
4) storing the result.

This keeps the DB schema stable while letting us iterate on models.

## Configure AgentCoast API to use local embeddings

Set these env vars:

```env
EMBEDDING_PROVIDER=http
EMBEDDING_URL=http://127.0.0.1:7999/v1/embeddings
EMBEDDING_MODEL=gemma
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
