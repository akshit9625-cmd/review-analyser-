import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // In a real deployment this is where you'd forward to an error-tracking
    // service (Sentry, etc). Logging to console keeps this dependency-free.
    console.error('Unhandled UI error:', error, info.componentStack)
  }

  private reset = () => this.setState({ error: null })

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen flex-col items-center justify-center gap-4 bg-bg p-6 text-center text-text">
          <h1 className="font-display text-lg font-bold">Something went wrong</h1>
          <p className="max-w-md text-sm text-text-2">
            The interface hit an unexpected error. Your conversations are saved locally and
            won&apos;t be lost.
          </p>
          <button
            type="button"
            onClick={this.reset}
            className="hover-glow rounded-md bg-brand-strong px-4 py-2 text-sm font-semibold text-on-brand-strong transition"
          >
            Try again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
