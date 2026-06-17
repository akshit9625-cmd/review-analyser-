"""Load .env and expose configuration constants."""

import os
from dotenv import load_dotenv

load_dotenv()

YELP_API_KEY: str | None = os.getenv("YELP_API_KEY")
YELP_API_BASE: str = "https://api.yelp.com/v3"
GROQ_API_KEY: str | None = os.getenv("GROQ_API_KEY")
GROQ_MODEL: str = os.getenv("GROQ_MODEL", "llama-3.1-8b-instant")
GROQ_TIMEOUT_SECONDS: float = float(os.getenv("GROQ_TIMEOUT_SECONDS", "15"))
GROQ_MAX_RETRIES: int = int(os.getenv("GROQ_MAX_RETRIES", "3"))
DB_PATH: str = os.getenv("DB_PATH", "reviews.db")
CHROMA_PATH: str = os.getenv("CHROMA_PATH", "./chroma_store")

# ── API security ─────────────────────────────────────────────────────────
# If set, all /api/* routes (except /api/health) require header X-API-Key.
API_KEY: str | None = os.getenv("API_KEY")
# Comma-separated list of allowed cross-origin frontends. Empty by default
# since the bundled web UI is served same-origin and needs no CORS at all.
ALLOWED_ORIGINS: list[str] = [
    o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()
]
RATE_LIMIT_PER_MINUTE: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "60"))
ASK_CACHE_TTL_SECONDS: int = int(os.getenv("ASK_CACHE_TTL_SECONDS", "600"))
