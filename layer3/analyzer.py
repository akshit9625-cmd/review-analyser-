"""Layer 3 — Validation Layer: LLM Q&A via Groq, sentiment classification, theme extraction."""

from groq import (
    APIConnectionError,
    APITimeoutError,
    Groq,
    InternalServerError,
    RateLimitError,
)
from transformers import pipeline
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.cluster import KMeans

from config import GROQ_API_KEY, GROQ_MAX_RETRIES, GROQ_MODEL, GROQ_TIMEOUT_SECONDS
from exceptions import AnalysisError

if not GROQ_API_KEY:
    raise EnvironmentError("GROQ_API_KEY is not set. Add it to your .env file.")

# The Groq SDK already retries these transient errors internally with
# exponential backoff (max_retries) before raising — we just need to give
# it a sane retry budget and a timeout so a stalled connection can't hang
# a request indefinitely.
_groq_client = Groq(
    api_key=GROQ_API_KEY,
    timeout=GROQ_TIMEOUT_SECONDS,
    max_retries=GROQ_MAX_RETRIES,
)

_TRANSIENT_GROQ_ERRORS = (APIConnectionError, APITimeoutError, RateLimitError, InternalServerError)

_sentiment_pipeline = pipeline(
    "sentiment-analysis",
    model="cardiffnlp/twitter-roberta-base-sentiment-latest",
)

_SENTIMENT_LABEL_MAP = {
    "label_0": "NEGATIVE",
    "label_1": "NEUTRAL",
    "label_2": "POSITIVE",
    "negative": "NEGATIVE",
    "neutral": "NEUTRAL",
    "positive": "POSITIVE",
}


def generate_answer(prompt: str) -> str:
    """Generate a grounded answer using the Groq API (llama3-8b-8192 by default).

    Args:
        prompt: The assembled prompt string from context_builder.build_prompt.

    Returns:
        The generated text answer as a stripped string.

    Raises:
        AnalysisError: If the Groq API call fails.
    """
    try:
        response = _groq_client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[{"role": "user", "content": prompt}],
            max_tokens=300,
            temperature=0.2,
        )
        return response.choices[0].message.content.strip()
    except _TRANSIENT_GROQ_ERRORS as exc:
        raise AnalysisError(
            f"Groq is temporarily unavailable after {GROQ_MAX_RETRIES} retries: {exc}"
        ) from exc
    except Exception as exc:
        raise AnalysisError(f"Groq answer generation failed: {exc}") from exc


def stream_chat(messages: list[dict]):
    """Stream a chat completion from Groq token-by-token.

    Args:
        messages: Chat-style message list (from context_builder.build_messages).

    Yields:
        Successive text chunks as they arrive from the model.

    Raises:
        AnalysisError: If the Groq API call fails.
    """
    try:
        stream = _groq_client.chat.completions.create(
            model=GROQ_MODEL,
            messages=messages,
            max_tokens=300,
            temperature=0.2,
            stream=True,
        )
        for chunk in stream:
            delta = chunk.choices[0].delta.content
            if delta:
                yield delta
    except _TRANSIENT_GROQ_ERRORS as exc:
        raise AnalysisError(
            f"Groq is temporarily unavailable after {GROQ_MAX_RETRIES} retries: {exc}"
        ) from exc
    except Exception as exc:
        raise AnalysisError(f"Groq answer generation failed: {exc}") from exc


def classify_sentiment(reviews: list[dict]) -> list[dict]:
    """Add sentiment and sentiment_score fields to each review dict.

    Args:
        reviews: List of review dicts, each must have a 'text' field.

    Returns:
        Same list (new dicts) with 'sentiment' (str) and 'sentiment_score'
        (float 0–1) added to each entry.

    Raises:
        AnalysisError: If sentiment classification fails.
    """
    if not reviews:
        return []

    texts = [r["text"][:512] for r in reviews]

    try:
        results = _sentiment_pipeline(texts, truncation=True, max_length=512)
    except Exception as exc:
        raise AnalysisError(f"Sentiment classification failed: {exc}") from exc

    enriched: list[dict] = []
    for review, result in zip(reviews, results):
        raw_label = result["label"].lower()
        normalized = _SENTIMENT_LABEL_MAP.get(raw_label, raw_label.upper())
        enriched.append(
            {
                **review,
                "sentiment": normalized,
                "sentiment_score": result["score"],
            }
        )

    return enriched


def extract_themes(reviews: list[dict]) -> dict:
    """Cluster reviews into 3 theme groups using KMeans on TF-IDF vectors.

    Args:
        reviews: List of review dicts, each must have a 'text' field.

    Returns:
        Dict mapping 'theme_0', 'theme_1', 'theme_2' to lists of the top
        5 keywords for each cluster.

    Raises:
        AnalysisError: If there are fewer than 3 reviews or clustering fails.
    """
    texts = [r["text"] for r in reviews]
    if len(texts) < 3:
        raise AnalysisError(
            f"Need at least 3 reviews for theme extraction, got {len(texts)}."
        )

    try:
        vectorizer = TfidfVectorizer(max_features=200, stop_words="english")
        X = vectorizer.fit_transform(texts)

        km = KMeans(n_clusters=3, random_state=42, n_init="auto")
        km.fit(X)

        feature_names = vectorizer.get_feature_names_out()
        themes: dict[str, list[str]] = {}
        for i, center in enumerate(km.cluster_centers_):
            top_indices = center.argsort()[-5:][::-1]
            themes[f"theme_{i}"] = [feature_names[j] for j in top_indices]

        return themes
    except AnalysisError:
        raise
    except Exception as exc:
        raise AnalysisError(f"Theme extraction failed: {exc}") from exc
