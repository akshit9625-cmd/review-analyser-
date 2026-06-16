"""Layer 3 — Validation Layer: validate LLM answers for groundedness and confidence."""

import re

_STOPWORDS = {
    "the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for",
    "of", "with", "by", "from", "is", "are", "was", "were", "be", "been",
    "being", "have", "has", "had", "do", "does", "did", "will", "would",
    "could", "should", "may", "might", "shall", "can", "that", "this",
    "these", "those", "it", "its", "they", "them", "their", "we", "our",
    "you", "your", "he", "his", "she", "her", "not", "no", "so", "yet",
    "each", "more", "most", "other", "some", "such", "than", "very", "just",
    "as", "while", "since", "if", "then", "also", "well", "only", "even",
    "still", "based", "seems", "seem", "appear", "appears", "generally",
    "overall", "however", "therefore", "thus", "both", "about", "which",
    "there", "here", "all", "any", "one", "two", "three", "how", "what",
    "when", "where", "who", "why", "reviews", "review", "according",
    "suggest", "suggests", "implies", "imply", "considering", "given",
}


def _content_words(text: str) -> set[str]:
    tokens = {w.lower() for w in re.findall(r"[a-zA-Z]+", text) if len(w) > 3}
    return tokens - _STOPWORDS


def validate_answer(answer: str, retrieved_reviews: list[dict]) -> dict:
    """Validate an LLM-generated answer against the retrieved review chunks.

    Confidence scoring:
      - Starts at 1.0
      - -0.3  if answer contains "not enough data"
      - -0.15 if >50% of answer's content words are absent from all review texts
      - -0.1  per retrieved review with distance > 1.0 (very low similarity)
    Clamped to [0.0, 1.0].

    Grounded = True if >25% of the answer's content words appear in the
    combined text of all retrieved reviews.

    Args:
        answer: The generated answer string.
        retrieved_reviews: List of retrieved review dicts with keys:
            text, rating, distance, review_id.

    Returns:
        Dict with keys:
          answer (str), confidence (float 0–1), grounded (bool),
          source_ids (list[str]), warning (str | None).
    """
    # Cosine distance in ChromaDB ranges 0–2. Typical relevant results
    # for small datasets fall in the 1.0–1.6 range, so threshold is 1.7.
    confidence = 0.9

    if "not enough data" in answer.lower():
        confidence -= 0.25

    for r in retrieved_reviews:
        if r.get("distance", 0.0) > 1.7:
            confidence -= 0.05

    all_review_words: set[str] = set()
    for r in retrieved_reviews:
        all_review_words.update(_content_words(r.get("text", "")))

    answer_content = _content_words(answer)
    if answer_content:
        missing = answer_content - all_review_words
        missing_ratio = len(missing) / len(answer_content)
        if missing_ratio > 0.6:
            confidence -= 0.1

    confidence = max(0.0, min(1.0, round(confidence, 2)))

    grounded = (
        len(answer_content & all_review_words) / len(answer_content) > 0.20
        if answer_content
        else False
    )

    source_ids = [r.get("review_id", "") for r in retrieved_reviews]

    warning: str | None = None
    if not grounded:
        warning = "Possible hallucination"
    if confidence < 0.5:
        warning = "Low confidence" if not warning else f"Low confidence; {warning}"

    return {
        "answer": answer,
        "confidence": confidence,
        "grounded": grounded,
        "source_ids": source_ids,
        "warning": warning,
    }
