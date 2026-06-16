"""Load .env and expose configuration constants."""

import os
from dotenv import load_dotenv

load_dotenv()

YELP_API_KEY: str | None = os.getenv("YELP_API_KEY")
YELP_API_BASE: str = "https://api.yelp.com/v3"
GROQ_API_KEY: str | None = os.getenv("GROQ_API_KEY")
GROQ_MODEL: str = os.getenv("GROQ_MODEL", "llama-3.1-8b-instant")
DB_PATH: str = os.getenv("DB_PATH", "reviews.db")
CHROMA_PATH: str = os.getenv("CHROMA_PATH", "./chroma_store")
