"""Production FastAPI server for review-analyzer."""

import concurrent.futures
import logging
import time
import warnings
from contextlib import asynccontextmanager

warnings.filterwarnings("ignore")

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, field_validator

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
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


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

class IngestRequest(BaseModel):
    business: str
    location: str
    limit: int = 50
    file: str | None = None

    @field_validator("business", "location")
    @classmethod
    def not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Field must not be empty.")
        return v.strip()


class AskRequest(BaseModel):
    business: str
    location: str
    query: str

    @field_validator("business", "location", "query")
    @classmethod
    def not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Field must not be empty.")
        return v.strip()


class AnalyzeRequest(BaseModel):
    business: str
    location: str


class CompareRequest(BaseModel):
    businesses: list[str]
    location: str
    query: str

    @field_validator("businesses")
    @classmethod
    def exactly_two(cls, v: list[str]) -> list[str]:
        if len(v) != 2:
            raise ValueError("Exactly 2 businesses required.")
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
def root() -> FileResponse:
    return FileResponse("web/index.html")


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

    logger.info("Ingested %d reviews for '%s'", len(reviews), req.business)
    return {"status": "ok", "count": len(reviews), "business": req.business}


@app.post("/api/ask")
def api_ask(req: AskRequest) -> dict:
    """RAG pipeline: retrieve → prompt → generate → validate."""
    from layer1.storage import load_history
    from layer2.context_builder import build_prompt
    from layer2.retriever import retrieve
    from layer3.analyzer import classify_sentiment, extract_themes, generate_answer
    from layer3.validator import validate_answer

    try:
        retrieved = retrieve(req.query, req.business, top_k=5)
    except RetrievalError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    prompt, source_ids = build_prompt(req.query, retrieved)

    try:
        answer = generate_answer(prompt)
    except AnalysisError as exc:
        raise HTTPException(status_code=500, detail=str(exc))

    validated = validate_answer(answer, retrieved)
    validated["source_ids"] = source_ids

    sentiments = classify_sentiment(retrieved)

    history = load_history(req.business)
    try:
        themes = extract_themes(history) if len(history) >= 3 else {}
    except AnalysisError:
        themes = {}

    return {
        "answer": validated["answer"],
        "confidence": validated["confidence"],
        "grounded": validated["grounded"],
        "warning": validated["warning"],
        "sources": _build_sources(retrieved, sentiments),
        "sentiment_breakdown": _sentiment_counts(sentiments),
        "themes": themes,
    }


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
    return {
        "name": business,
        "answer": validated["answer"],
        "confidence": validated["confidence"],
        "grounded": validated["grounded"],
        "warning": validated["warning"],
        "sources": _build_sources(retrieved, sentiments),
        "sentiment_breakdown": _sentiment_counts(sentiments),
        "themes": themes,
    }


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
