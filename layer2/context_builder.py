"""Layer 2 — Retrieval Layer: assemble the LLM prompt from retrieved reviews."""

MAX_HISTORY_TURNS = 6  # 3 user/assistant exchanges


def build_messages(
    query: str,
    retrieved: list[dict],
    history: list[dict] | None = None,
) -> tuple[list[dict], list[str]]:
    """Build a chat-style message list for a conversational, multi-turn ask.

    Unlike build_prompt (single-shot CLI use), this keeps the review
    grounding in a system message and carries prior turns forward so
    follow-up questions ("what about the negative ones?") resolve against
    the conversation, not just the latest message in isolation.

    Args:
        query: The user's latest natural language question.
        retrieved: Reviews retrieved for THIS query (from retriever.retrieve).
        history: Prior turns as [{"role": "user"|"assistant", "content": str}, ...],
            oldest first. Trimmed to the most recent MAX_HISTORY_TURNS.

    Returns:
        A tuple of (messages, source_review_ids) ready to pass to the LLM.
    """
    review_lines = "\n".join(
        f"[{i + 1}] (Rating: {r['rating']}/5) {r['text']}"
        for i, r in enumerate(retrieved)
    )
    source_ids = [r["review_id"] for r in retrieved]

    system_prompt = (
        "You are analyzing customer reviews for a business, in an ongoing chat.\n"
        "Answer the user's question using ONLY the reviews provided below.\n"
        "Use the prior conversation turns (if any) to understand follow-up "
        "questions and pronouns, but ground every factual claim in the "
        "reviews below — not in your own assumptions.\n"
        'If the answer cannot be found in the reviews, say "Not enough data."\n\n'
        f"REVIEWS:\n{review_lines}"
    )

    messages = [{"role": "system", "content": system_prompt}]
    for turn in (history or [])[-MAX_HISTORY_TURNS:]:
        messages.append({"role": turn["role"], "content": turn["content"]})
    messages.append({"role": "user", "content": query})

    return messages, source_ids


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
