import { useState } from 'react'
import { useAppState } from '../hooks/useAppState'
import { AnalyzeModal } from './AnalyzeModal'
import { ChatPanel } from './ChatPanel'
import { CompareModal } from './CompareModal'
import { Sidebar } from './Sidebar'

export function AppShell() {
  const { state } = useAppState()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [analyzeOpen, setAnalyzeOpen] = useState(false)
  const [compareOpen, setCompareOpen] = useState(false)

  return (
    <div className="flex h-screen overflow-hidden text-text">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <ChatPanel
        onOpenSidebar={() => setSidebarOpen(true)}
        onOpenAnalyze={() => setAnalyzeOpen(true)}
        onOpenCompare={() => setCompareOpen(true)}
      />
      <AnalyzeModal
        business={state.currentBusiness}
        open={analyzeOpen}
        onClose={() => setAnalyzeOpen(false)}
      />
      <CompareModal
        business={state.currentBusiness}
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
      />
    </div>
  )
}
