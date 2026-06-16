"""Layer 2 — Retrieval Layer: assemble the LLM prompt from retrieved reviews."""


def build_prompt(query: str, retrieved: list[dict]) -> tuple[str, list[str]]:
    """Build a grounded prompt for the LLM from retrieved review chunks.

    Args:
        query: The user's natural language question.
        retrieved: List of retrieved review dicts (from retriever.retrieve),
            each with keys: text, rating, review_id.

    Returns:
        A tuple of (prompt_string, source_review_ids) where source_review_ids
        lists the review IDs referenced in the prompt for downstream citation.
    """
    review_lines = "\n".join(
        f"[{i + 1}] (Rating: {r['rating']}/5) {r['text']}"
        for i, r in enumerate(retrieved)
    )
    source_ids = [r["review_id"] for r in retrieved]

    prompt = (
        "You are analyzing customer reviews for a business.\n"
        "Answer the user's question using ONLY the reviews provided below.\n"
        'If the answer cannot be found in the reviews, say "Not enough data."\n\n'
        f"REVIEWS:\n{review_lines}\n\n"
        f"USER QUESTION: {query}\n\n"
        "ANSWER:"
    )

    return prompt, source_ids
