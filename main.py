"""review-analyzer: CLI entry point for the 3-layer RAG pipeline."""

import argparse
import concurrent.futures
import sys

from rich.console import Console
from rich.progress import Progress, SpinnerColumn, TextColumn

from exceptions import AnalysisError, FetchError, RetrievalError, StorageError
from layer1.embedder import embed_texts
from layer1.fetcher import fetch_reviews  # now CSV-based
from layer1.storage import load_history, save_reviews
from layer2.context_builder import build_prompt
from layer2.retriever import retrieve
from layer3.analyzer import classify_sentiment, extract_themes, generate_answer
from layer3.reporter import print_analysis, print_comparison
from layer3.validator import validate_answer


def _con(no_color: bool = False) -> Console:
    return Console(no_color=no_color)


def cmd_ingest(args: argparse.Namespace) -> None:
    """Layer 1 pipeline: fetch → embed → store."""
    con = _con(args.no_color)

    with Progress(
        SpinnerColumn(),
        TextColumn("[progress.description]{task.description}"),
        console=con,
        transient=True,
    ) as progress:
        t = progress.add_task("Loading reviews from CSV...", total=None)

        try:
            reviews = fetch_reviews(
                args.business, args.location, limit=args.limit, file_path=args.file
            )
        except FetchError as exc:
            con.print(f"[red]Fetch error:[/red] {exc}")
            sys.exit(1)

        if args.verbose:
            con.print(reviews)

        progress.update(t, description=f"Embedding {len(reviews)} reviews...")
        texts = [r["text"] for r in reviews]
        embeddings = embed_texts(texts)

        progress.update(t, description="Storing to SQLite + ChromaDB...")
        try:
            save_reviews(reviews, embeddings)
        except StorageError as exc:
            con.print(f"[red]Storage error:[/red] {exc}")
            sys.exit(1)

    con.print(
        f"[green]✓[/green] Stored [bold]{len(reviews)}[/bold] reviews "
        f"for [bold]{args.business}[/bold] in {args.location}."
    )


def cmd_ask(args: argparse.Namespace) -> None:
    """Layer 2+3 pipeline: retrieve → prompt → generate → validate → report."""
    con = _con(args.no_color)

    with Progress(
        SpinnerColumn(),
        TextColumn("[progress.description]{task.description}"),
        console=con,
        transient=True,
    ) as progress:
        t = progress.add_task("Retrieving relevant reviews...", total=None)

        try:
            retrieved = retrieve(args.query, args.business, top_k=5)
        except RetrievalError as exc:
            con.print(f"[red]Retrieval error:[/red] {exc}")
            sys.exit(1)

        if args.verbose:
            con.print(retrieved)

        progress.update(t, description="Building prompt...")
        prompt, source_ids = build_prompt(args.query, retrieved)

        progress.update(t, description="Generating answer (flan-t5)...")
        try:
            answer = generate_answer(prompt)
        except AnalysisError as exc:
            con.print(f"[red]Generation error:[/red] {exc}")
            sys.exit(1)

        progress.update(t, description="Validating answer...")
        validated = validate_answer(answer, retrieved)
        validated["source_ids"] = source_ids

        progress.update(t, description="Classifying sentiment...")
        try:
            sentiments = classify_sentiment(retrieved)
        except AnalysisError as exc:
            con.print(f"[yellow]Sentiment warning:[/yellow] {exc}")
            sentiments = retrieved

        progress.update(t, description="Extracting themes...")
        history = load_history(args.business)
        try:
            themes = extract_themes(history) if len(history) >= 3 else {}
        except AnalysisError:
            themes = {}

    print_analysis(
        business=args.business,
        query=args.query,
        validated=validated,
        sentiments=sentiments,
        themes=themes,
        no_color=args.no_color,
    )


def cmd_analyze(args: argparse.Namespace) -> None:
    """Layer 2+3 pipeline: load all history → sentiment + themes → report (no Q&A)."""
    con = _con(args.no_color)

    with Progress(
        SpinnerColumn(),
        TextColumn("[progress.description]{task.description}"),
        console=con,
        transient=True,
    ) as progress:
        t = progress.add_task("Loading stored reviews...", total=None)

        try:
            reviews = load_history(args.business)
        except StorageError as exc:
            con.print(f"[red]Storage error:[/red] {exc}")
            sys.exit(1)

        if not reviews:
            con.print(
                f"[red]No reviews found for '{args.business}'. "
                "Run `ingest` first.[/red]"
            )
            sys.exit(1)

        if args.verbose:
            con.print(reviews)

        progress.update(t, description=f"Classifying sentiment for {len(reviews)} reviews...")
        try:
            sentiments = classify_sentiment(reviews)
        except AnalysisError as exc:
            con.print(f"[yellow]Sentiment warning:[/yellow] {exc}")
            sentiments = reviews

        progress.update(t, description="Extracting themes...")
        try:
            themes = extract_themes(reviews)
        except AnalysisError as exc:
            con.print(f"[yellow]Theme extraction skipped:[/yellow] {exc}")
            themes = {}

    validated = {
        "answer": "",
        "confidence": 1.0,
        "grounded": True,
        "source_ids": [],
        "warning": None,
    }
    print_analysis(
        business=args.business,
        query="",
        validated=validated,
        sentiments=sentiments,
        themes=themes,
        no_color=args.no_color,
    )


def _run_full_pipeline(
    business: str,
    location: str,
    query: str,
) -> dict:
    """Run the full retrieval + generation + analysis pipeline for one business."""
    retrieved = retrieve(query, business, top_k=5)
    prompt, source_ids = build_prompt(query, retrieved)
    answer = generate_answer(prompt)
    validated = validate_answer(answer, retrieved)
    validated["source_ids"] = source_ids

    history = load_history(business)
    sentiments = classify_sentiment(history if history else retrieved)
    try:
        themes = extract_themes(history) if len(history) >= 3 else {}
    except AnalysisError:
        themes = {}

    return {
        "name": business,
        "query": query,
        "validated": validated,
        "sentiments": sentiments,
        "themes": themes,
    }


def cmd_compare(args: argparse.Namespace) -> None:
    """Run the full pipeline for two businesses in parallel and compare."""
    con = _con(args.no_color)
    businesses: list[str] = args.businesses

    con.print(
        f"Comparing [bold]{businesses[0]}[/bold] vs [bold]{businesses[1]}[/bold] "
        f"— [dim]{args.query}[/dim]"
    )

    results: dict[str, dict] = {}
    errors: list[str] = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        futures = {
            executor.submit(_run_full_pipeline, b, args.location, args.query): b
            for b in businesses
        }
        for future in concurrent.futures.as_completed(futures):
            biz = futures[future]
            try:
                results[biz] = future.result()
            except Exception as exc:
                errors.append(f"[red]Pipeline failed for '{biz}':[/red] {exc}")

    for err in errors:
        con.print(err)
    if errors:
        sys.exit(1)

    print_comparison(
        business_a=results[businesses[0]],
        business_b=results[businesses[1]],
        no_color=args.no_color,
    )


def main() -> None:
    """Parse CLI arguments and dispatch to the appropriate subcommand."""
    parser = argparse.ArgumentParser(
        prog="review-analyzer",
        description="RAG-based CLI tool for analyzing business reviews.",
    )
    parser.add_argument(
        "--verbose", action="store_true", help="Show raw API responses and intermediate data."
    )
    parser.add_argument(
        "--no-color", action="store_true", dest="no_color", help="Disable Rich color output."
    )

    subparsers = parser.add_subparsers(dest="command", required=True)

    # ingest
    p_ingest = subparsers.add_parser(
        "ingest", help="Load reviews from a CSV file and store them (Layer 1 only)."
    )
    p_ingest.add_argument("--business", required=True, help="Business name to tag reviews with.")
    p_ingest.add_argument("--location", required=True, help="Location (e.g. 'New York, NY').")
    p_ingest.add_argument(
        "--file", default=None,
        help="Path to CSV file (default: amazon_reviews.csv in project root)."
    )
    p_ingest.add_argument("--limit", type=int, default=50, help="Max reviews to load (default 50).")
    p_ingest.set_defaults(func=cmd_ingest)

    # ask
    p_ask = subparsers.add_parser(
        "ask", help="Ask a natural-language question about stored reviews (Layers 2+3)."
    )
    p_ask.add_argument("--business", required=True)
    p_ask.add_argument("--location", required=True)
    p_ask.add_argument("--query", required=True, help="Natural language question.")
    p_ask.set_defaults(func=cmd_ask)

    # analyze
    p_analyze = subparsers.add_parser(
        "analyze", help="Run sentiment and theme analysis on all stored reviews (Layers 2+3)."
    )
    p_analyze.add_argument("--business", required=True)
    p_analyze.add_argument("--location", required=True)
    p_analyze.set_defaults(func=cmd_analyze)

    # compare
    p_compare = subparsers.add_parser(
        "compare", help="Compare two businesses side-by-side using the full pipeline."
    )
    p_compare.add_argument(
        "--businesses", nargs=2, required=True, metavar="BUSINESS",
        help="Two business names to compare."
    )
    p_compare.add_argument("--location", required=True)
    p_compare.add_argument("--query", required=True)
    p_compare.set_defaults(func=cmd_compare)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
