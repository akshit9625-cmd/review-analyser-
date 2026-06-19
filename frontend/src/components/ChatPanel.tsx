import { useAppState } from '../hooks/useAppState'
import { clearConversation } from '../state/conversationStore'
import { useChat } from '../hooks/useChat'
import { ChatHeader } from './ChatHeader'
import { ChatInput } from './ChatInput'
import { ChatMessages } from './ChatMessages'

export function ChatPanel({
  onOpenSidebar,
  onOpenAnalyze,
  onOpenCompare,
}: {
  onOpenSidebar: () => void
  onOpenAnalyze: () => void
  onOpenCompare: () => void
}) {
  const { state, currentBusinessCount } = useAppState()
  const { messages, streaming, send, regenerate, isSending } = useChat(state.currentBusiness)

  function handleClear() {
    if (!state.currentBusiness) return
    const ok = window.confirm(
      `Clear the conversation with "${state.currentBusiness}"? This only clears local chat history, not the ingested reviews.`,
    )
    if (ok) clearConversation(state.currentBusiness)
  }

  return (
    <main className="flex h-full min-w-0 flex-1 flex-col">
      <ChatHeader
        business={state.currentBusiness}
        count={currentBusinessCount}
        onOpenSidebar={onOpenSidebar}
        onClear={handleClear}
        onOpenAnalyze={onOpenAnalyze}
        onOpenCompare={onOpenCompare}
      />
      <ChatMessages
        business={state.currentBusiness}
        messages={messages}
        streaming={streaming}
        onAsk={send}
        onRegenerate={regenerate}
      />
      <ChatInput disabled={!state.currentBusiness} isSending={isSending} onSend={send} />
    </main>
  )
}
