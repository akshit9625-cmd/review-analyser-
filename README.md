# review-analyzer

A CLI tool for RAG-based business review analysis using a strict 3-layer architecture.

## Architecture

```
Layer 1 — Knowledge   : fetcher.py  embedder.py  storage.py
Layer 2 — Retrieval   : retriever.py  context_builder.py
Layer 3 — Validation  : analyzer.py  validator.py  reporter.py
```

No file imports from a higher-numbered layer.

## Setup

### 1. Create and activate a virtual environment

```bash
python3 -m venv venv
source venv/bin/activate
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Configure your API key

```bash
cp .env.example .env
# Edit .env and set YELP_API_KEY=<your key>
```

Get a free Yelp Fusion API key at https://docs.developer.yelp.com/docs/fusion-intro

---

## Subcommands

### `ingest` — fetch and store reviews (Layer 1 only)

```bash
python main.py ingest --business "Starbucks" --location "New York, NY" --limit 40
```

Fetches up to 40 reviews from Yelp, embeds them with `all-MiniLM-L6-v2`,
and stores them in `reviews.db` (SQLite) and `./chroma_store` (ChromaDB).
Shows a Rich progress spinner during fetch and embedding.

---

### `ask` — answer a question about stored reviews (Layers 2+3)

```bash
python main.py ask \
  --business "Starbucks" \
  --location "New York, NY" \
  --query "What do customers complain about most?"
```

Retrieves the top-5 most relevant reviews via ChromaDB, builds a grounded
prompt, generates an answer with `google/flan-t5-base`, validates it for
confidence and groundedness, then prints a 4-panel Rich report:
Answer · Sources · Sentiment Breakdown · Themes.

Requires `ingest` to have been run first for this business.

---

### `analyze` — full sentiment and theme analysis (Layers 2+3, no Q&A)

```bash
python main.py analyze \
  --business "Starbucks" \
  --location "New York, NY"
```

Loads all stored reviews from SQLite, classifies sentiment with
`cardiffnlp/twitter-roberta-base-sentiment-latest`, clusters themes via
KMeans on TF-IDF, and prints the Sentiment Breakdown + Themes panels.

Requires `ingest` to have been run first for this business.

---

### `compare` — side-by-side comparison of two businesses

```bash
python main.py compare \
  --businesses "Starbucks" "Dunkin" \
  --location "New York, NY" \
  --query "Which has better service?"
```

Runs the full pipeline (retrieve → generate → validate → analyse) for both
businesses in parallel using `concurrent.futures.ThreadPoolExecutor`, then
renders a side-by-side Rich comparison panel.

Both businesses must have been ingested first.

---

## Global flags

| Flag | Effect |
|------|--------|
| `--verbose` | Print raw API responses and intermediate data |
| `--no-color` | Disable all Rich terminal styling |

Example:

```bash
python main.py --no-color ask --business "Starbucks" --location "New York, NY" \
  --query "Is the coffee good?"
```

---

## Data storage

| Store | Location | Contents |
|-------|----------|----------|
| SQLite | `reviews.db` | All review metadata |
| ChromaDB | `./chroma_store/` | Review embeddings + metadata |

Override paths via `.env`:

```
DB_PATH=/tmp/my_reviews.db
CHROMA_PATH=/tmp/my_chroma
```

---

## Running the API server (`app.py`)

```bash
uvicorn app:app --host 0.0.0.0 --port 8000
```

### Frontend

The web UI is a React + TypeScript + Vite app in `frontend/`, built into
`web/` (which `app.py` serves directly — `GET /` serves `web/index.html`,
static assets are mounted at `/static`). It is **not** built automatically;
build it before starting the server, and rebuild after frontend changes:

```bash
cd frontend
npm install        # first time only
npm run build       # outputs into ../web — overwrites it
```

`web/` is gitignored as a build artifact (see `frontend/`'s own
`package.json`/`vite.config.ts` for the toolchain: React 19, Tailwind v4,
Vitest + React Testing Library). Other useful commands from `frontend/`:

| Command | Purpose |
|---|---|
| `npm run dev` | Vite dev server with HMR, for iterating on the UI (proxy `/api/*` to a running `uvicorn` instance, or just rebuild + reload) |
| `npm run build` | Type-check (`tsc -b`) then production build into `../web` |
| `npm run lint` | ESLint (includes React Hooks correctness rules and Fast Refresh boundary checks) |
| `npm test` | Run the Vitest suite once |
| `npm run test:watch` | Vitest in watch mode |

### Reliability

- Groq calls use the SDK's built-in retry/backoff (`GROQ_MAX_RETRIES`, default 3)
  and a request timeout (`GROQ_TIMEOUT_SECONDS`, default 15s), so a transient
  network blip or rate limit doesn't fail the request outright.
- `ask` and `compare` responses are cached in-memory per `(business, query)`
  for `ASK_CACHE_TTL_SECONDS` (default 600s) to avoid re-embedding and
  re-hitting Groq for repeated questions. Cache is invalidated automatically
  when a business is re-ingested. Cache is per-process (not shared across
  multiple uvicorn workers).

### Security

The server is locked down by default before exposing it beyond localhost:

| Setting | Purpose |
|---|---|
| `API_KEY` | If set, all `/api/*` routes (except `/api/health`) require header `X-API-Key: <value>`. Unset by default for local dev — the server logs a warning. |
| `ALLOWED_ORIGINS` | Comma-separated CORS allowlist. Empty by default — the bundled `web/` UI is served same-origin and needs no CORS. |
| `RATE_LIMIT_PER_MINUTE` | Per-IP request cap (default 60), in-memory sliding window. |

The `ingest` endpoint's `file` field only accepts a bare filename (no `/`,
`\`, or `..`) to prevent path traversal to arbitrary files on the server.

Before exposing this server to the internet, set `API_KEY` and `ALLOWED_ORIGINS`
in `.env`.
