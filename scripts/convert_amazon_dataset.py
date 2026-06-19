"""One-off data prep: convert the Datafiniti Amazon Consumer Reviews zip
into the flat CSV schema review-analyzer's ingest pipeline expects
(business_name, text, rating, author, time_created, id).

Source: ../../consumer amazon reviews datasets.zip
  - 1429_1.csv
  - Datafiniti_Amazon_Consumer_Reviews_of_Amazon_Products.csv
  - Datafiniti_Amazon_Consumer_Reviews_of_Amazon_Products_May19.csv

business_name is "<brand> - <product name>" so a single product is the
unit ingest/ask/analyze operate on, e.g.:

  python main.py ingest --business "Amazon - Amazon Kindle E-Reader 6\" Wifi (8th Generation, 2016)" \\
      --location "N/A" --file amazon_reviews.csv --limit 1000

Run: python scripts/convert_amazon_dataset.py
"""

import csv
import hashlib
import io
import zipfile
from pathlib import Path

ZIP_PATH = Path(__file__).parent.parent.parent / "consumer amazon reviews datasets.zip"
OUT_PATH = Path(__file__).parent.parent / "amazon_reviews.csv"

SOURCE_FILES = [
    "1429_1.csv",
    "Datafiniti_Amazon_Consumer_Reviews_of_Amazon_Products.csv",
    "Datafiniti_Amazon_Consumer_Reviews_of_Amazon_Products_May19.csv",
]

OUT_FIELDS = ["id", "business_name", "text", "rating", "author", "time_created"]


def clean(value: str | None) -> str:
    return (value or "").strip()


def clean_name(value: str | None) -> str:
    """Some 'name'/'brand' cells in this dataset contain embedded newlines
    with repeated/garbled trailing text, e.g. 'Echo (White),,,\\r\\nEcho (White),,,'.
    Take the first line and strip trailing junk commas so it's usable as a
    CLI --business argument."""
    first_line = clean(value).splitlines()[0] if clean(value) else ""
    return first_line.rstrip(", ").strip()


def row_id(row: dict) -> str:
    """Prefer the dataset's own review id (almost always blank in this
    dataset); fall back to a content hash of the review itself — NOT the
    top-level 'id' column, which identifies the *product*, not the review,
    and would collapse every review of a product into one fake duplicate."""
    given = clean(row.get("reviews.id"))
    if given:
        return given
    basis = "|".join(
        clean(row.get(k)) for k in ("name", "reviews.username", "reviews.date", "reviews.text")
    )
    return hashlib.sha1(basis.encode("utf-8")).hexdigest()[:16]


def business_name(row: dict) -> str:
    brand = clean_name(row.get("brand"))
    name = clean_name(row.get("name"))
    if brand and name:
        return f"{brand} - {name}"
    return brand or name or "Unknown"


def main() -> None:
    if not ZIP_PATH.exists():
        raise SystemExit(f"Dataset zip not found: {ZIP_PATH}")

    seen_ids: set[str] = set()
    written = skipped_no_text = skipped_dupe = 0

    with zipfile.ZipFile(ZIP_PATH) as zf, open(OUT_PATH, "w", newline="", encoding="utf-8") as out_f:
        writer = csv.DictWriter(out_f, fieldnames=OUT_FIELDS)
        writer.writeheader()

        for fname in SOURCE_FILES:
            with zf.open(fname) as raw:
                stream = io.TextIOWrapper(raw, encoding="utf-8-sig", errors="replace", newline="")
                reader = csv.DictReader(stream)
                for row in reader:
                    row = {(k or "").strip(): v for k, v in row.items()}

                    text = clean(row.get("reviews.text"))
                    if not text:
                        skipped_no_text += 1
                        continue

                    rid = row_id(row)
                    if rid in seen_ids:
                        skipped_dupe += 1
                        continue
                    seen_ids.add(rid)

                    writer.writerow(
                        {
                            "id": rid,
                            "business_name": business_name(row),
                            "text": text,
                            "rating": clean(row.get("reviews.rating")) or "3.0",
                            "author": clean(row.get("reviews.username")) or "Anonymous",
                            "time_created": clean(row.get("reviews.date")) or "2024-01-01",
                        }
                    )
                    written += 1
            print(f"  processed {fname}")

    print(f"\nWrote {written} rows to {OUT_PATH}")
    print(f"Skipped {skipped_no_text} rows with no review text")
    print(f"Skipped {skipped_dupe} duplicate review ids")


if __name__ == "__main__":
    main()
