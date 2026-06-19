"""Production FastAPI server for review-analyzer."""

import collections
import concurrent.futures
import json
import logging
import threading
import time
import warnings
from contextlib import asynccontextmanager
from typing import Literal

warnings.filterwarnings("ignore")

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import HTMLResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

import cache
from config import ALLOWED_ORIGINS, API_KEY, RATE_LIMIT_PER_MINUTE
from exceptions import AnalysisError, FetchError, RetrievalError, StorageError

logging.basicConfig(
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    datefmt="%H:%M:%S",
    level=logging.INFO,
)
logger = logging.getLogger("review-analyzer")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Loading ML models…")
    from layer1.embedder import embed_query
    from layer3.analyzer import classify_sentiment
    embed_query("warmup")
    logger.info("Models ready. Server is up.")
    yield
    logger.info("Shutting down.")


app = FastAPI(
    title="Review Analyzer",
    version="2.0.0",
    description="RAG-based business review analysis API",
    lifespan=lifespan,
)

app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,  # empty by default: bundled web UI is same-origin
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

if not API_KEY:
    logger.warning(
        "API_KEY is not set — /api/* routes are unauthenticated. "
        "Set API_KEY in .env before exposing this server publicly."
    )

_PUBLIC_PATHS = {"/", "/api/health"}
_rate_buckets: dict[str, collections.deque] = collections.defaultdict(collections.deque)
_rate_lock = threading.Lock()


@app.middleware("http")
async def security_middleware(request: Request, call_next):
    path = request.url.path
    if path.startswith("/static") or path in _PUBLIC_PATHS:
        return await call_next(request)

    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    with _rate_lock:
        bucket = _rate_buckets[client_ip]
        while bucket and now - bucket[0] > 60:
            bucket.popleft()
        if len(bucket) >= RATE_LIMIT_PER_MINUTE:
            return JSONResponse(
                status_code=429, content={"detail": "Rate limit exceeded. Try again shortly."}
            )
        bucket.append(now)

    if API_KEY and request.headers.get("X-API-Key") != API_KEY:
        return JSONResponse(status_code=401, content={"detail": "Missing or invalid API key."})

    return await call_next(request)


@app.middleware("http")
async def log_requests(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    ms = (time.perf_counter() - start) * 1000
    logger.info("%s %s → %d  (%.0fms)", request.method, request.url.path, response.status_code, ms)
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error("Unhandled error on %s: %s", request.url.path, exc, exc_info=True)
    return JSONResponse(status_code=500, content={"detail": "Internal server error."})


app.mount("/static", StaticFiles(directory="web"), name="static")


# ── Request / Response models ─────────────────────────────────────────────────

def _safe_filename(v: str | None) -> str | None:
    if v is None:
        return v
    if "/" in v or "\\" in v or ".." in v:
        raise ValueError("file must be a bare filename within the project directory.")
    return v


class IngestRequest(BaseModel):
    business: str = Field(max_length=200)
    location: str = Field(max_length=200)
    limit: int = Field(default=50, ge=1, le=500)
    file: str | None = None

    @field_validator("business", "location")
    @classmethod
    def not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Field must not be empty.")
        return v.strip()

    @field_validator("file")
    @classmethod
    def safe_filename(cls, v: str | None) -> str | None:
        return _safe_filename(v)


class LiveIngestRequest(BaseModel):
    query: str = Field(max_length=200)
    limit: int = Field(default=100, ge=1, le=500)

    @field_validator("query")
    @classmethod
    def not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Field must not be empty.")
        return v.strip()


class AskRequest(BaseModel):
    business: str = Field(max_length=200)
    location: str = Field(max_length=200)
    query: str = Field(max_length=1000)

    @field_validator("business", "location", "query")
    @classmethod
    def not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Field must not be empty.")
        return v.strip()


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=2000)


class AskStreamRequest(BaseModel):
    business: str = Field(max_length=200)
    location: str = Field(max_length=200)
    query: str = Field(max_length=1000)
    history: list[ChatTurn] = Field(default_factory=list, max_length=20)

    @field_validator("business", "location", "query")
    @classmethod
    def not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Field must not be empty.")
        return v.strip()


class AnalyzeRequest(BaseModel):
    business: str = Field(max_length=200)
    location: str = Field(max_length=200)


class CompareRequest(BaseModel):
    businesses: list[str]
    location: str = Field(max_length=200)
    query: str = Field(max_length=1000)

    @field_validator("businesses")
    @classmethod
    def exactly_two(cls, v: list[str]) -> list[str]:
        if len(v) != 2:
            raise ValueError("Exactly 2 businesses required.")
        if any(not b.strip() or len(b) > 200 for b in v):
            raise ValueError("Business names must be non-empty and under 200 characters.")
        return v


# ── Helpers ───────────────────────────────────────────────────────────────────

def _sentiment_counts(sentiments: list[dict]) -> dict:
    counts: dict[str, int] = {"POSITIVE": 0, "NEUTRAL": 0, "NEGATIVE": 0}
    for s in sentiments:
        label = s.get("sentiment", "NEUTRAL")
        counts[label] = counts.get(label, 0) + 1
    return counts


def _build_sources(retrieved: list[dict], sentiments: list[dict]) -> list[dict]:
    by_id = {s.get("review_id", s.get("id", "")): s for s in sentiments}
    return [
        {
            "review_id": r.get("review_id", ""),
            "text": r["text"],
            "rating": r["rating"],
            "distance": round(r.get("distance", 0.0), 3),
            "sentiment": by_id.get(r.get("review_id", ""), {}).get("sentiment", "N/A"),
            "sentiment_score": round(
                by_id.get(r.get("review_id", ""), {}).get("sentiment_score", 0.0), 3
            ),
        }
        for r in retrieved
    ]


# ── Routes ────────────────────────────────────────────────────────────────────

@app.get("/", include_in_schema=False)
def root() -> HTMLResponse:
    """Serve the web UI with the API key injected server-side at request
    time, so the secret never has to live in any built JS bundle.

    Injected as the first thing in <head> rather than matched against a
    specific script tag: the frontend is a Vite build with hashed,
    content-addressed filenames (e.g. assets/index-Cx9f2a1b.js), so there's
    no stable tag to string-replace against. This is safe regardless of
    bundle structure — module scripts always defer execution until after
    the document has parsed, so an inline script earlier in <head> always
    runs first.
    """
    with open("web/index.html") as f:
        html = f.read()
    key_literal = "null" if API_KEY is None else repr(API_KEY)
    injected = f"<script>window.__API_KEY__={key_literal};</script>"
    return HTMLResponse(html.replace("<head>", f"<head>{injected}", 1))


@app.get("/api/health")
def health() -> dict:
    """Health check endpoint."""
    return {"status": "ok", "version": "2.0.0"}


@app.get("/api/businesses")
def api_businesses() -> dict:
    """Return all ingested businesses with review counts."""
    import sqlite3
    from config import DB_PATH
    try:
        conn = sqlite3.connect(DB_PATH)
        rows = conn.execute(
            "SELECT business_name, COUNT(*) FROM reviews GROUP BY business_name ORDER BY business_name"
        ).fetchall()
        conn.close()
        return {"businesses": [{"name": r[0], "count": r[1]} for r in rows]}
    except Exception:
        return {"businesses": []}


@app.get("/api/csv-files")
def api_csv_files() -> dict:
    """List CSV files in the project root available to ingest from."""
    from pathlib import Path
    files = sorted(p.name for p in Path(".").glob("*.csv"))
    return {"files": files}


@app.get("/api/csv-businesses")
def api_csv_businesses(file: str | None = None) -> dict:
    """List distinct business_name values (with review counts) in a CSV file,
    so the UI can offer autocomplete instead of requiring exact strings."""
    from layer1.fetcher import list_businesses

    try:
        file = _safe_filename(file)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    try:
        businesses = list_businesses(file)
    except FetchError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return {"businesses": businesses}


@app.post("/api/ingest")
def api_ingest(req: IngestRequest) -> dict:
    """Load reviews from CSV and store in SQLite + ChromaDB."""
    from layer1.embedder import embed_texts
    from layer1.fetcher import fetch_reviews
    from layer1.storage import save_reviews

    try:
        reviews = fetch_reviews(req.business, req.location, req.limit, req.file)
    except FetchError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    embeddings = embed_texts([r["text"] for r in reviews])

    try:
        save_reviews(reviews, embeddings)
    except StorageError as exc:
        raise HTTPException(status_code=500, detail=str(exc))

    cache.invalidate_business(req.business)
    logger.info("Ingested %d reviews for '%s'", len(reviews), req.business)
    return {"status": "ok", "count": len(reviews), "business": req.business}


@app.post("/api/ingest/live")
def api_ingest_live(req: LiveIngestRequest) -> dict:
    """Resolve a free-text game name to a real Steam listing and ingest its
    live reviews — no pre-existing file needed."""
    from layer1.embedder import embed_texts
    from layer1.fetcher import fetch_steam_reviews
    from layer1.storage import save_reviews

    try:
        business, reviews = fetch_steam_reviews(req.query, req.limit)
    except FetchError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    embeddings = embed_texts([r["text"] for r in reviews])

    try:
        save_reviews(reviews, embeddings)
    except StorageError as exc:
        raise HTTPException(status_code=500, detail=str(exc))

    cache.invalidate_business(business)
    logger.info("Live-ingested %d Steam reviews for '%s'", len(reviews), business)
    return {"status": "ok", "count": len(reviews), "business": business}


@app.post("/api/ask")
def api_ask(req: AskRequest) -> dict:
    """RAG pipeline: retrieve → prompt → generate → validate."""
    from layer1.storage import load_history
    from layer2.context_builder import build_prompt
    from layer2.retriever import retrieve
    from layer3.analyzer import classify_sentiment, extract_themes, generate_answer
    from layer3.validator import validate_answer

    cached = cache.get(req.business, req.query)
    if cached is not None:
        return {**cached, "cached": True}

    try:
        retrieved = retrieve(req.query, req.business, top_k=5)
    except RetrievalError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    prompt, source_ids = build_prompt(req.query, retrieved)

    try:
        answer = generate_answer(prompt)
    except AnalysisError as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    validated = validate_answer(answer, retrieved)
    validated["source_ids"] = source_ids

    sentiments = classify_sentiment(retrieved)

    history = load_history(req.business)
    try:
        themes = extract_themes(history) if len(history) >= 3 else {}
    except AnalysisError:
        themes = {}

    result = {
        "answer": validated["answer"],
        "confidence": validated["confidence"],
        "grounded": validated["grounded"],
        "warning": validated["warning"],
        "sources": _build_sources(retrieved, sentiments),
        "sentiment_breakdown": _sentiment_counts(sentiments),
        "themes": themes,
    }
    cache.set(req.business, req.query, result)
    return {**result, "cached": False}


@app.post("/api/ask/stream")
def api_ask_stream(req: AskStreamRequest) -> StreamingResponse:
    """Conversational RAG pipeline: retrieve → stream tokens → finalize.

    Streams newline-delimited JSON events:
      {"type": "token", "text": "..."}   — one per generated chunk
      {"type": "done", ...}              — final answer + confidence/sources/sentiment/themes
      {"type": "error", "detail": "..."} — on failure

    Unlike /api/ask, this carries `history` (prior turns in the chat) into
    the prompt so follow-up questions have context, and isn't cached —
    answers depend on conversation state, not just (business, query).
    """
    from layer1.storage import load_history
    from layer2.context_builder import build_messages
    from layer2.retriever import retrieve
    from layer3.analyzer import classify_sentiment, extract_themes, stream_chat
    from layer3.validator import validate_answer

    try:
        retrieved = retrieve(req.query, req.business, top_k=5)
    except RetrievalError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    history_dicts = [{"role": t.role, "content": t.content} for t in req.history]
    messages, _source_ids = build_messages(req.query, retrieved, history_dicts)

    def event_stream():
        chunks: list[str] = []
        try:
            for token in stream_chat(messages):
                chunks.append(token)
                yield json.dumps({"type": "token", "text": token}) + "\n"
        except AnalysisError as exc:
            yield json.dumps({"type": "error", "detail": str(exc)}) + "\n"
            return

        answer = "".join(chunks).strip()
        validated = validate_answer(answer, retrieved)

        try:
            sentiments = classify_sentiment(retrieved)
        except AnalysisError:
            sentiments = retrieved

        biz_history = load_history(req.business)
        try:
            themes = extract_themes(biz_history) if len(biz_history) >= 3 else {}
        except AnalysisError:
            themes = {}

        yield json.dumps({
            "type": "done",
            "answer": validated["answer"],
            "confidence": validated["confidence"],
            "grounded": validated["grounded"],
            "warning": validated["warning"],
            "sources": _build_sources(retrieved, sentiments),
            "sentiment_breakdown": _sentiment_counts(sentiments),
            "themes": themes,
        }) + "\n"

    return StreamingResponse(event_stream(), media_type="application/x-ndjson")


@app.post("/api/analyze")
def api_analyze(req: AnalyzeRequest) -> dict:
    """Sentiment + theme analysis on all stored reviews."""
    from layer1.storage import load_history
    from layer3.analyzer import classify_sentiment, extract_themes

    reviews = load_history(req.business)
    if not reviews:
        raise HTTPException(
            status_code=404,
            detail=f"No reviews found for '{req.business}'. Run ingest first.",
        )

    sentiments = classify_sentiment(reviews)

    try:
        themes = extract_themes(reviews) if len(reviews) >= 3 else {}
    except AnalysisError:
        themes = {}

    return {
        "total": len(reviews),
        "sentiment_breakdown": _sentiment_counts(sentiments),
        "themes": themes,
        "reviews": [
            {
                "text": r["text"],
                "rating": r["rating"],
                "author": r.get("author", "Anonymous"),
                "time_created": r.get("time_created", ""),
                "sentiment": r.get("sentiment", "N/A"),
            }
            for r in sentiments
        ],
    }


def _run_pipeline(business: str, location: str, query: str) -> dict:
    from layer1.storage import load_history
    from layer2.context_builder import build_prompt
    from layer2.retriever import retrieve
    from layer3.analyzer import classify_sentiment, extract_themes, generate_answer
    from layer3.validator import validate_answer

    cached = cache.get(business, query)
    if cached is not None:
        return {**cached, "name": business}

    retrieved = retrieve(query, business, top_k=5)
    prompt, source_ids = build_prompt(query, retrieved)
    answer = generate_answer(prompt)
    validated = validate_answer(answer, retrieved)
    validated["source_ids"] = source_ids
    sentiments = classify_sentiment(retrieved)
    history = load_history(business)
    try:
        themes = extract_themes(history) if len(history) >= 3 else {}
    except AnalysisError:
        themes = {}
    result = {
        "answer": validated["answer"],
        "confidence": validated["confidence"],
        "grounded": validated["grounded"],
        "warning": validated["warning"],
        "sources": _build_sources(retrieved, sentiments),
        "sentiment_breakdown": _sentiment_counts(sentiments),
        "themes": themes,
    }
    cache.set(business, query, result)
    return {**result, "name": business}


@app.post("/api/compare")
def api_compare(req: CompareRequest) -> dict:
    """Run full pipeline for two businesses in parallel."""
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        futures = {
            executor.submit(_run_pipeline, b, req.location, req.query): b
            for b in req.businesses
        }
        results: dict[str, dict] = {}
        for future in concurrent.futures.as_completed(futures):
            biz = futures[future]
            try:
                results[biz] = future.result()
            except Exception as exc:
                raise HTTPException(status_code=500, detail=f"Pipeline failed for '{biz}': {exc}")

    return {"business_a": results[req.businesses[0]], "business_b": results[req.businesses[1]]}
