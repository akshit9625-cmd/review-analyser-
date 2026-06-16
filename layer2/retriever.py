"""Layer 2 — Retrieval Layer: query ChromaDB for relevant reviews."""

import chromadb

from config import CHROMA_PATH
from exceptions import RetrievalError
from layer1.embedder import embed_query

_chroma_client = chromadb.PersistentClient(path=CHROMA_PATH)
_collection = _chroma_client.get_or_create_collection("reviews")


def retrieve(
    query: str,
    business_name: str,
    top_k: int = 5,
) -> list[dict]:
    """Retrieve the top-k most relevant reviews for a query from ChromaDB.

    Embeds the query, filters by business_name metadata, and returns the
    closest matching review chunks sorted ascending by distance.

    Args:
        query: Natural language question to retrieve reviews for.
        business_name: Filter results to this business only.
        top_k: Number of top results to return.

    Returns:
        List of dicts with keys: text, rating, distance, review_id.
        Sorted ascending by distance (closest = most relevant first).

    Raises:
        RetrievalError: If ChromaDB has no data for the business or the
            query fails.
    """
    query_embedding = embed_query(query)

    try:
        results = _collection.query(
            query_embeddings=[query_embedding],
            n_results=top_k,
            where={"business_name": business_name},
            include=["documents", "distances", "metadatas"],
        )
    except Exception as exc:
        raise RetrievalError(f"ChromaDB query failed: {exc}") from exc

    documents = results.get("documents", [[]])[0]
    if not documents:
        raise RetrievalError(
            f"No reviews found for '{business_name}'. Run `ingest` first."
        )

    distances = results["distances"][0]
    metadatas = results["metadatas"][0]

    retrieved = [
        {
            "text": doc,
            "rating": meta.get("rating", 0.0),
            "distance": dist,
            "review_id": meta.get("review_id", ""),
        }
        for doc, dist, meta in zip(documents, distances, metadatas)
    ]

    retrieved.sort(key=lambda x: x["distance"])
    return retrieved
