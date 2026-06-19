"""Layer 1 — Knowledge Layer: load reviews from a local CSV file, or live
from the Steam Store API (no key required) for the "type a name, fetch
real-time reviews" flow."""

import csv
import hashlib
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import requests

from exceptions import FetchError

DEFAULT_CSV = Path(__file__).parent.parent / "amazon_reviews.csv"

_STEAM_SEARCH_URL = "https://store.steampowered.com/api/storesearch/"
_STEAM_REVIEWS_URL = "https://store.steampowered.com/appreviews/{appid}"


def _stable_id(business_name: str, text: str, author: str, time_created: str) -> str:
    """Deterministic id for rows with no 'id' column, so re-ingesting the
    same CSV upserts instead of duplicating every row under a fresh
    random id."""
    basis = "|".join((business_name, text, author, time_created))
    return hashlib.sha1(basis.encode("utf-8")).hexdigest()[:16]


def fetch_reviews(
    business_name: str,
    location: str,
    limit: int = 50,
    file_path: str | None = None,
) -> list[dict]:
    """Load reviews for a business from a CSV file.

    The CSV may contain reviews for multiple businesses using a 'business_name'
    column — only rows matching `business_name` (case-insensitive) are returned.
    If no 'business_name' column exists, all rows are loaded.

    Required columns: text
    Optional columns: business_name, rating, author, time_created, id

    Defaults to amazon_reviews.csv in the project root if --file is not specified.

    Args:
        business_name: Business name to filter rows by (and tag each review with).
        location: Location string to tag each review with.
        limit: Maximum number of reviews to return.
        file_path: Path to CSV file. Defaults to amazon_reviews.csv in project root.

    Returns:
        List of review dicts with keys: id, text, rating, time_created,
        author, business_name, location.

    Raises:
        FetchError: If the file is not found, missing 'text' column, or no
            reviews match the given business_name.
    """
    path = Path(file_path) if file_path else DEFAULT_CSV

    if not path.exists():
        raise FetchError(
            f"CSV file not found: {path}\n"
            "Create amazon_reviews.csv in the project root or pass --file <path>."
        )

    reviews: list[dict] = []

    try:
        with open(path, newline="", encoding="utf-8") as f:
            reader = csv.DictReader(f)

            if not reader.fieldnames or "text" not in reader.fieldnames:
                raise FetchError(
                    f"CSV must have at least a 'text' column. "
                    f"Found: {list(reader.fieldnames or [])}"
                )

            has_business_col = "business_name" in (reader.fieldnames or [])

            for row in reader:
                if len(reviews) >= limit:
                    break

                # Filter by business_name column if it exists
                if has_business_col:
                    row_biz = row.get("business_name", "").strip().lower()
                    if row_biz != business_name.lower():
                        continue

                text = row.get("text", "").strip()
                if not text:
                    continue

                author = row.get("author", "").strip() or "Anonymous"
                time_created = row.get("time_created", "").strip() or "2024-01-01"
                row_id = row.get("id", "").strip() or _stable_id(
                    business_name, text, author, time_created
                )

                reviews.append(
                    {
                        "id": row_id,
                        "text": text,
                        "rating": float(row.get("rating") or 3.0),
                        "time_created": time_created,
                        "author": author,
                        "business_name": business_name,
                        "location": location,
                    }
                )
    except FetchError:
        raise
    except Exception as exc:
        raise FetchError(f"Failed to read CSV '{path}': {exc}") from exc

    if not reviews:
        raise FetchError(
            f"No reviews found for '{business_name}' in '{path}'.\n"
            "Check the business_name column matches exactly (case-insensitive)."
        )

    return reviews


def list_businesses(file_path: str | None = None) -> list[dict]:
    """List distinct business_name values in a CSV file with review counts.

    Used to power UI autocomplete so users don't have to know exact
    business_name strings in advance. Returns [] if the CSV has no
    business_name column (single-business file).

    Args:
        file_path: Path to CSV file. Defaults to amazon_reviews.csv in project root.

    Returns:
        List of {"name": str, "count": int}, sorted by count descending.

    Raises:
        FetchError: If the file is not found or can't be read.
    """
    path = Path(file_path) if file_path else DEFAULT_CSV

    if not path.exists():
        raise FetchError(f"CSV file not found: {path}")

    counts: Counter = Counter()
    try:
        with open(path, newline="", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            if not reader.fieldnames or "business_name" not in reader.fieldnames:
                return []
            for row in reader:
                name = row.get("business_name", "").strip()
                if name:
                    counts[name] += 1
    except Exception as exc:
        raise FetchError(f"Failed to read CSV '{path}': {exc}") from exc

    return [
        {"name": name, "count": n}
        for name, n in sorted(counts.items(), key=lambda kv: -kv[1])
    ]


def _resolve_steam_appid(game_name: str) -> tuple[int, str]:
    """Resolve a free-text game name to a Steam appid + canonical title via
    the store's public search endpoint (no key needed). Takes the top hit."""
    try:
        resp = requests.get(
            _STEAM_SEARCH_URL,
            params={"term": game_name, "cc": "us", "l": "en"},
            timeout=10,
        )
        resp.raise_for_status()
        items = resp.json().get("items", [])
    except requests.RequestException as exc:
        raise FetchError(f"Steam search failed: {exc}") from exc

    if not items:
        raise FetchError(
            f"No Steam game found matching '{game_name}'. Try a more exact title."
        )
    return items[0]["id"], items[0]["name"]


def fetch_steam_reviews(game_name: str, limit: int = 100) -> tuple[str, list[dict]]:
    """Fetch real, live reviews for a game from the Steam Store API.

    Resolves `game_name` to an appid via search, then pages through
    /appreviews (up to 100 per page, per Steam's API) until `limit` is
    reached or there are no more reviews.

    Returns:
        (canonical_game_name, reviews) — reviews shaped like fetch_reviews().

    Raises:
        FetchError: If no matching game is found, or the reviews request fails.
    """
    appid, canonical_name = _resolve_steam_appid(game_name)

    reviews: list[dict] = []
    cursor = "*"
    while len(reviews) < limit:
        try:
            resp = requests.get(
                _STEAM_REVIEWS_URL.format(appid=appid),
                params={
                    "json": 1,
                    "filter": "recent",
                    "language": "english",
                    "purchase_type": "all",
                    "num_per_page": min(100, limit - len(reviews)),
                    "cursor": cursor,
                },
                timeout=10,
            )
            resp.raise_for_status()
            data = resp.json()
        except requests.RequestException as exc:
            raise FetchError(f"Steam reviews request failed: {exc}") from exc

        page = data.get("reviews", [])
        if not page:
            break

        for r in page:
            text = (r.get("review") or "").strip()
            if not text:
                continue
            author = r.get("author", {})
            created = datetime.fromtimestamp(
                r.get("timestamp_created", 0), tz=timezone.utc
            ).strftime("%Y-%m-%d")
            # Steam reviews are thumbs up/down, not star ratings — approximate
            # on the same 1-5 scale the rest of the app expects.
            rating = 5.0 if r.get("voted_up") else 1.0
            reviews.append(
                {
                    "id": r.get("recommendationid") or _stable_id(
                        canonical_name, text, str(author.get("steamid", "")), created
                    ),
                    "text": text,
                    "rating": rating,
                    "time_created": created,
                    "author": author.get("personaname") or "Steam user",
                    "business_name": canonical_name,
                    "location": "Steam",
                }
            )

        next_cursor = data.get("cursor")
        if not next_cursor or next_cursor == cursor:
            break
        cursor = next_cursor

    if not reviews:
        raise FetchError(f"No reviews found on Steam for '{canonical_name}'.")

    return canonical_name, reviews[:limit]
