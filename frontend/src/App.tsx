import { AppShell } from './components/AppShell'
import { ErrorBoundary } from './components/ErrorBoundary'
import { AppStateProvider } from './state/AppStateContext'
import { ToastProvider } from './state/ToastContext'

function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppStateProvider>
          <AppShell />
        </AppStateProvider>
      </ToastProvider>
    </ErrorBoundary>
  )
}

export default App
