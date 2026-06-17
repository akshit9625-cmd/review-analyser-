"""In-memory TTL cache for repeated (business, query) lookups.

Avoids re-embedding and re-hitting Groq for identical questions asked
within the TTL window. Not shared across processes — fine for a single
uvicorn worker; swap for Redis if scaling to multiple workers/instances.
"""

import threading
import time

from config import ASK_CACHE_TTL_SECONDS

_MAX_ENTRIES = 256

_store: dict[str, tuple[float, dict]] = {}
_lock = threading.Lock()


def _key(business: str, query: str) -> str:
    return f"{business.strip().lower()}::{query.strip().lower()}"


def get(business: str, query: str) -> dict | None:
    k = _key(business, query)
    with _lock:
        entry = _store.get(k)
        if entry is None:
            return None
        expires_at, value = entry
        if time.time() > expires_at:
            del _store[k]
            return None
        return value


def set(business: str, query: str, value: dict) -> None:
    k = _key(business, query)
    with _lock:
        if len(_store) >= _MAX_ENTRIES and k not in _store:
            oldest_key = min(_store, key=lambda kk: _store[kk][0])
            del _store[oldest_key]
        _store[k] = (time.time() + ASK_CACHE_TTL_SECONDS, value)


def invalidate_business(business: str) -> None:
    """Drop all cached answers for a business, e.g. after re-ingesting."""
    prefix = f"{business.strip().lower()}::"
    with _lock:
        for k in [kk for kk in _store if kk.startswith(prefix)]:
            del _store[k]
