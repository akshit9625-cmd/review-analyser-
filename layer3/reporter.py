"""Layer 3 — Validation Layer: Rich terminal output. No print() calls."""

from rich.columns import Columns
from rich.console import Console
from rich.panel import Panel
from rich.table import Table
from rich.text import Text


def _console(no_color: bool = False) -> Console:
    return Console(no_color=no_color)


def _confidence_bar(confidence: float, width: int = 20) -> Text:
    filled = int(confidence * width)
    bar = "█" * filled + "░" * (width - filled)
    color = "green" if confidence >= 0.7 else "yellow" if confidence >= 0.4 else "red"
    return Text(f"[{bar}] {confidence:.0%}", style=color)


def _sentiment_bar(sentiments: list[dict], width: int = 40) -> Text:
    total = len(sentiments)
    if total == 0:
        return Text("No sentiment data available.", style="dim")

    counts: dict[str, int] = {"POSITIVE": 0, "NEUTRAL": 0, "NEGATIVE": 0}
    for s in sentiments:
        label = s.get("sentiment", "NEUTRAL")
        counts[label] = counts.get(label, 0) + 1

    pos = int((counts["POSITIVE"] / total) * width)
    neu = int((counts["NEUTRAL"] / total) * width)
    neg = width - pos - neu

    bar = Text()
    bar.append("█" * pos, style="green")
    bar.append("█" * neu, style="yellow")
    bar.append("█" * max(neg, 0), style="red")
    bar.append(
        f"  +{counts['POSITIVE']} (pos)  ~{counts['NEUTRAL']} (neu)  "
        f"-{counts['NEGATIVE']} (neg)"
    )
    return bar


def print_analysis(
    business: str,
    query: str,
    validated: dict,
    sentiments: list[dict],
    themes: dict,
    no_color: bool = False,
) -> None:
    """Render the full analysis report to the terminal using Rich panels.

    Args:
        business: Business name for the report header.
        query: The user's original question (pass empty string for analyze mode).
        validated: Output dict from validator.validate_answer.
        sentiments: List of review dicts enriched with 'sentiment' and
            'sentiment_score' fields (from analyzer.classify_sentiment).
        themes: Theme dict from analyzer.extract_themes, or empty dict.
        no_color: Disable Rich color output.
    """
    con = _console(no_color)

    # Panel 1: Answer (only in ask mode)
    if query and validated.get("answer"):
        answer_text = Text()
        answer_text.append(validated["answer"] + "\n\n", style="bold white")
        answer_text.append("Confidence: ")
        answer_text.append_text(_confidence_bar(validated["confidence"]))
        if validated.get("warning"):
            answer_text.append(f"\n  {validated['warning']}", style="bold yellow")
        con.print(
            Panel(
                answer_text,
                title=f"[bold cyan]Answer[/bold cyan] — {business}",
                subtitle=f"[dim]{query}[/dim]",
            )
        )

    # Panel 2: Sources
    cited_ids = set(validated.get("source_ids", []))
    cited_reviews = [
        r for r in sentiments
        if r.get("id", r.get("review_id", "")) in cited_ids
    ]
    if cited_reviews:
        table = Table(show_header=True, header_style="bold magenta", expand=True)
        table.add_column("Review ID", style="dim", max_width=22)
        table.add_column("Snippet", ratio=3)
        table.add_column("Rating", justify="center", width=8)
        table.add_column("Sentiment", justify="center", width=12)

        for r in cited_reviews:
            rid = r.get("id", r.get("review_id", ""))
            snippet = r["text"][:80] + ("…" if len(r["text"]) > 80 else "")
            sentiment = r.get("sentiment", "N/A")
            color = {"POSITIVE": "green", "NEUTRAL": "yellow", "NEGATIVE": "red"}.get(
                sentiment, "white"
            )
            table.add_row(
                rid,
                snippet,
                f"{r['rating']}★",
                Text(sentiment, style=color),
            )
        con.print(Panel(table, title="[bold cyan]Sources[/bold cyan]"))

    # Panel 3: Sentiment breakdown
    con.print(
        Panel(
            _sentiment_bar(sentiments),
            title="[bold cyan]Sentiment Breakdown[/bold cyan]",
        )
    )

    # Panel 4: Themes
    if themes:
        theme_panels = []
        for theme_name, keywords in themes.items():
            kw_text = Text()
            kw_text.append(theme_name.replace("_", " ").title() + "\n\n", style="bold")
            for kw in keywords[:5]:
                kw_text.append(f"  • {kw}\n")
            theme_panels.append(Panel(kw_text, expand=True))
        con.print(Panel(Columns(theme_panels), title="[bold cyan]Themes[/bold cyan]"))


def print_comparison(
    business_a: dict,
    business_b: dict,
    no_color: bool = False,
) -> None:
    """Render a side-by-side Rich comparison of two business analyses.

    Args:
        business_a: Dict with keys: name, validated, sentiments, themes, query.
        business_b: Dict with keys: name, validated, sentiments, themes, query.
        no_color: Disable Rich color output.
    """
    con = _console(no_color)

    def _make_panel(biz: dict) -> Panel:
        content = Text()
        content.append(biz["validated"]["answer"] + "\n\n", style="bold white")
        content.append("Confidence: ")
        content.append_text(_confidence_bar(biz["validated"]["confidence"]))
        if biz["validated"].get("warning"):
            content.append(f"\n  {biz['validated']['warning']}", style="bold yellow")
        content.append("\n\nSentiment:\n")
        content.append_text(_sentiment_bar(biz["sentiments"], width=30))
        if biz.get("themes"):
            content.append("\n\nTop Themes:\n")
            for theme_name, keywords in biz["themes"].items():
                content.append(f"  {theme_name}: ", style="bold")
                content.append(", ".join(keywords[:3]) + "\n")
        return Panel(
            content,
            title=f"[bold cyan]{biz['name']}[/bold cyan]",
            expand=True,
        )

    con.print(
        Panel(
            Columns([_make_panel(business_a), _make_panel(business_b)]),
            title="[bold magenta]Business Comparison[/bold magenta]",
        )
    )
