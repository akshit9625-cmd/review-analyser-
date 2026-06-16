"""Layer 1 — Knowledge Layer: load reviews from a local CSV file."""

import csv
import uuid
from pathlib import Path

from exceptions import FetchError

DEFAULT_CSV = Path(__file__).parent.parent / "reviews.csv"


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

    Defaults to reviews.csv in the project root if --file is not specified.

    Args:
        business_name: Business name to filter rows by (and tag each review with).
        location: Location string to tag each review with.
        limit: Maximum number of reviews to return.
        file_path: Path to CSV file. Defaults to reviews.csv in project root.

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
            "Create reviews.csv in the project root or pass --file <path>."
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

                reviews.append(
                    {
                        "id": row.get("id", "").strip() or str(uuid.uuid4()),
                        "text": text,
                        "rating": float(row.get("rating") or 3.0),
                        "time_created": row.get("time_created", "").strip() or "2024-01-01",
                        "author": row.get("author", "").strip() or "Anonymous",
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
