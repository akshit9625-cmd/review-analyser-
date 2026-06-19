import { useSyncExternalStore } from 'react'
import { getSnapshot, subscribe, type ChatMessage } from '../state/conversationStore'

const EMPTY: ChatMessage[] = []

/** Reactively subscribes to the stored conversation for one business. */
export function useConversation(business: string | null): ChatMessage[] {
  const all = useSyncExternalStore(subscribe, getSnapshot)
  if (!business) return EMPTY
  return all[business] ?? EMPTY
}
