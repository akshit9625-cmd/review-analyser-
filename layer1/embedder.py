"""Layer 1 — Knowledge Layer: embed review texts using sentence-transformers."""

from sentence_transformers import SentenceTransformer

from exceptions import EmbeddingError

_MODEL_NAME = "all-MiniLM-L6-v2"
_model: SentenceTransformer = SentenceTransformer(_MODEL_NAME)


def embed_texts(texts: list[str]) -> list[list[float]]:
    """Embed a list of strings into dense vectors.

    Args:
        texts: Strings to embed.

    Returns:
        List of embedding vectors, one per input text.

    Raises:
        EmbeddingError: If embedding fails.
    """
    try:
        embeddings = _model.encode(texts, show_progress_bar=False)
        return [emb.tolist() for emb in embeddings]
    except Exception as exc:
        raise EmbeddingError(f"Failed to embed texts: {exc}") from exc


def embed_query(query: str) -> list[float]:
    """Embed a single query string into a dense vector.

    Args:
        query: The query to embed.

    Returns:
        Embedding vector as a list of floats.

    Raises:
        EmbeddingError: If embedding fails.
    """
    try:
        embedding = _model.encode([query], show_progress_bar=False)
        return embedding[0].tolist()
    except Exception as exc:
        raise EmbeddingError(f"Failed to embed query: {exc}") from exc
