"""One-off cleanup: remove duplicate reviews and migrate every row to the
new stable content-hash id scheme.

Background: layer1/fetcher.py used to assign a fresh random uuid4() to
every CSV row that had no 'id' column, so re-running `ingest` for the
same business duplicated every row instead of upserting it. That's been
fixed to derive a deterministic id from row content instead — but rows
already stored under the old random ids won't match the new id on the
next ingest, so they'd duplicate one more time before settling. This
script dedupes by content right now AND renames every surviving row to
its new stable id, so all future re-ingests are true upserts.

Run from the review-analyzer directory: python scripts/dedupe_reviews.py
"""

import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import chromadb  # noqa: E402

from config import CHROMA_PATH, DB_PATH  # noqa: E402
from layer1.fetcher import _stable_id  # noqa: E402


def main() -> None:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    rows = conn.execute("SELECT * FROM reviews").fetchall()

    client = chromadb.PersistentClient(path=CHROMA_PATH)
    collection = client.get_or_create_collection("reviews")

    # Group by content; keep the first row per group, mark the rest as
    # duplicates to delete outright.
    keep_by_key: dict[tuple, sqlite3.Row] = {}
    dupes: list[str] = []
    dupes_per_business: dict[str, int] = {}

    for row in rows:
        author = row["author"] or "Anonymous"
        time_created = row["time_created"] or "2024-01-01"
        key = (row["business_name"], row["text"], author, time_created)
        if key in keep_by_key:
            dupes.append(row["id"])
            dupes_per_business[row["business_name"]] = dupes_per_business.get(row["business_name"], 0) + 1
        else:
            keep_by_key[key] = row

    if dupes:
        conn.executemany("DELETE FROM reviews WHERE id = ?", [(i,) for i in dupes])
        conn.commit()
        collection.delete(ids=dupes)

    # Migrate surviving rows to the new deterministic id, where different.
    renames: list[tuple[str, str, sqlite3.Row]] = []
    for key, row in keep_by_key.items():
        business_name, text, author, time_created = key
        new_id = _stable_id(business_name, text, author, time_created)
        if new_id != row["id"]:
            renames.append((row["id"], new_id, row))

    if renames:
        old_ids = [old for old, _, _ in renames]
        got = collection.get(ids=old_ids, include=["embeddings", "documents", "metadatas"])
        by_old_id = {
            i: (doc, emb, meta)
            for i, doc, emb, meta in zip(got["ids"], got["documents"], got["embeddings"], got["metadatas"])
        }

        new_ids, new_docs, new_embs, new_metas = [], [], [], []
        for old_id, new_id, _row in renames:
            if old_id not in by_old_id:
                continue
            doc, emb, meta = by_old_id[old_id]
            meta = dict(meta)
            meta["review_id"] = new_id
            new_ids.append(new_id)
            new_docs.append(doc)
            new_embs.append(emb)
            new_metas.append(meta)

        collection.delete(ids=old_ids)
        if new_ids:
            collection.upsert(ids=new_ids, embeddings=new_embs, documents=new_docs, metadatas=new_metas)

        for old_id, new_id, _row in renames:
            conn.execute("UPDATE reviews SET id = ? WHERE id = ?", (new_id, old_id))
        conn.commit()

    conn.close()

    if dupes:
        print(f"Removed {len(dupes)} duplicate reviews:")
        for biz, n in sorted(dupes_per_business.items(), key=lambda kv: -kv[1]):
            print(f"  {biz}: -{n}")
    else:
        print("No content duplicates found.")
    print(f"Migrated {len(renames)} rows to the new stable id scheme.")


if __name__ == "__main__":
    main()
