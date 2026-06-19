import type { AskResult, ChatTurn } from '../types/api'

export interface UserMessage {
  role: 'user'
  text: string
  ts: number
}
export interface BotMessage {
  role: 'bot'
  data: AskResult
  ts: number
}
export interface ErrorMessage {
  role: 'bot'
  error: string
  ts: number
}
export type ChatMessage = UserMessage | BotMessage | ErrorMessage

const STORAGE_KEY = 'ra_chats_v2'
const EMPTY: ChatMessage[] = []
const MAX_HISTORY_TURNS = 8

type Listener = () => void
const listeners = new Set<Listener>()

function loadFromStorage(): Record<string, ChatMessage[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Record<string, ChatMessage[]>) : {}
  } catch {
    return {}
  }
}

let cache = loadFromStorage()

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache))
  } catch {
    // localStorage full or unavailable (private mode) — chat still works
    // for this session, it just won't survive a reload. Not worth surfacing
    // as a hard error to the user mid-conversation.
  }
}

function emit() {
  for (const listener of listeners) listener()
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getSnapshot(): Record<string, ChatMessage[]> {
  return cache
}

export function getMessages(business: string): ChatMessage[] {
  return cache[business] ?? EMPTY
}

export function appendMessage(business: string, msg: ChatMessage): void {
  cache = { ...cache, [business]: [...(cache[business] ?? EMPTY), msg] }
  persist()
  emit()
}

export function removeMessageByTs(business: string, ts: number): void {
  cache = { ...cache, [business]: (cache[business] ?? EMPTY).filter((m) => m.ts !== ts) }
  persist()
  emit()
}

export function clearConversation(business: string): void {
  if (!(business in cache)) return
  const next = { ...cache }
  delete next[business]
  cache = next
  persist()
  emit()
}

/**
 * Prior turns to send the LLM for context, in {role, content} form. Drops a
 * dangling trailing user message (e.g. right after regenerating, once the
 * old bot reply for it has been removed) so it isn't echoed back as both
 * "prior context" and "current question".
 */
export function historyFor(business: string): ChatTurn[] {
  const raw = cache[business] ?? EMPTY
  const trimmed = raw.length && raw[raw.length - 1].role === 'user' ? raw.slice(0, -1) : raw

  const out: ChatTurn[] = []
  for (const msg of trimmed) {
    if (msg.role === 'user') out.push({ role: 'user', content: msg.text })
    else if ('data' in msg) out.push({ role: 'assistant', content: msg.data.answer })
  }
  return out.slice(-MAX_HISTORY_TURNS)
}
