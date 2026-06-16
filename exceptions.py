"""All custom exceptions for review-analyzer. One source of truth."""


class FetchError(Exception):
    """Raised when the Yelp API fetch fails."""


class EmbeddingError(Exception):
    """Raised when text embedding fails."""


class StorageError(Exception):
    """Raised when a database read/write fails."""


class RetrievalError(Exception):
    """Raised when ChromaDB retrieval fails or returns no results."""


class AnalysisError(Exception):
    """Raised when LLM analysis or theme extraction fails."""


class ValidationError(Exception):
    """Raised when answer validation fails."""
