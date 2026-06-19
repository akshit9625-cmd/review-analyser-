// Mirrors the backend's Pydantic response/request shapes (review-analyzer/app.py).
// Keep in sync manually — there's no shared schema generation in this project.

export type Sentiment = 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE' | 'N/A'

export interface Business {
  name: string
  count: number
}

export interface SourceReview {
  review_id: string
  text: string
  rating: number
  distance: number
  sentiment: Sentiment
  sentiment_score: number
}

export interface SentimentBreakdown {
  POSITIVE: number
  NEUTRAL: number
  NEGATIVE: number
}

/** theme_0, theme_1, ... -> top keywords for that cluster */
export type Themes = Record<string, string[]>

export interface AskResult {
  answer: string
  confidence: number
  grounded: boolean
  warning: string | null
  sources: SourceReview[]
  sentiment_breakdown: SentimentBreakdown
  themes: Themes
  cached?: boolean
}

export interface AnalyzeReview {
  text: string
  rating: number
  author: string
  time_created: string
  sentiment: string
}

export interface AnalyzeResult {
  total: number
  sentiment_breakdown: SentimentBreakdown
  themes: Themes
  reviews: AnalyzeReview[]
}

export interface CompareSide extends AskResult {
  name: string
}

export interface CompareResult {
  business_a: CompareSide
  business_b: CompareSide
}

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export type StreamEvent =
  | { type: 'token'; text: string }
  | ({ type: 'done' } & AskResult)
  | { type: 'error'; detail: string }

export interface IngestResponse {
  status: 'ok'
  count: number
  business: string
}
