"""Layer 1 — Knowledge Layer: persist reviews in SQLite and ChromaDB."""

import sqlite3
from datetime import datetime, timezone
from pathlib import Path

import chromadb

from config import DB_PATH, CHROMA_PATH
from exceptions import StorageError

_DB_FILE = Path(DB_PATH)

_chroma_client = chromadb.PersistentClient(path=CHROMA_PATH)
_collection = _chroma_client.get_or_create_collection("reviews")


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(_DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn


def _init_db() -> None:
    with _get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS reviews (
                id            TEXT PRIMARY KEY,
                business_name TEXT NOT NULL,
                location      TEXT NOT NULL,
                text          TEXT NOT NULL,
                rating        REAL NOT NULL,
                time_created  TEXT,
                author        TEXT,
                embedded_at   TIMESTAMP
            )
            """
        )
        conn.commit()


_init_db()


def save_reviews(reviews: list[dict], embeddings: list[list[float]]) -> None:
    """Upsert reviews into both SQLite and ChromaDB.

    Args:
        reviews: List of review dicts (as returned by fetcher.fetch_reviews).
        embeddings: Embedding vectors in the same order as reviews.

    Raises:
        StorageError: If the write to either store fails.
    """
    if len(reviews) != len(embeddings):
        raise StorageError("reviews and embeddings lists must have the same length.")

    now = datetime.now(timezone.utc).isoformat()

    try:
        with _get_conn() as conn:
            conn.executemany(
                """
                INSERT OR REPLACE INTO reviews
                    (id, business_name, location, text, rating,
                     time_created, author, embedded_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        r["id"],
                        r["business_name"],
                        r["location"],
                        r["text"],
                        r["rating"],
                        r.get("time_created"),
                        r.get("author"),
                        now,
                    )
                    for r in reviews
                ],
            )
            conn.commit()
    except Exception as exc:
        raise StorageError(f"SQLite write failed: {exc}") from exc

    try:
        _collection.upsert(
            ids=[r["id"] for r in reviews],
            embeddings=embeddings,
            documents=[r["text"] for r in reviews],
            metadatas=[
                {
                    "business_name": r["business_name"],
                    "rating": float(r["rating"]),
                    "review_id": r["id"],
                }
                for r in reviews
            ],
        )
    except Exception as exc:
        raise StorageError(f"ChromaDB write failed: {exc}") from exc


def load_history(business_name: str) -> list[dict]:
    """Load all stored reviews for a business from SQLite.

    Args:
        business_name: The business name to filter by.

    Returns:
        List of review dicts with all stored fields.

    Raises:
        StorageError: If the read fails.
    """
    try:
        with _get_conn() as conn:
            rows = conn.execute(
                """
                SELECT * FROM reviews
                WHERE business_name = ?
                ORDER BY time_created DESC
                """,
                (business_name,),
            ).fetchall()
        return [dict(row) for row in rows]
    except Exception as exc:
        raise StorageError(f"SQLite read failed: {exc}") from exc
