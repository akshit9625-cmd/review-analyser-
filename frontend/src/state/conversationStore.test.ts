import { beforeEach, describe, expect, it } from 'vitest'
import {
  appendMessage,
  clearConversation,
  getMessages,
  historyFor,
  removeMessageByTs,
} from './conversationStore'

const BIZ = 'Acme Widgets'

describe('conversationStore', () => {
  beforeEach(() => {
    localStorage.clear()
    clearConversation(BIZ)
  })

  it('appends messages and reads them back in order', () => {
    appendMessage(BIZ, { role: 'user', text: 'hi', ts: 1 })
    appendMessage(BIZ, {
      role: 'bot',
      ts: 2,
      data: {
        answer: 'hello',
        confidence: 0.9,
        grounded: true,
        warning: null,
        sources: [],
        sentiment_breakdown: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
        themes: {},
      },
    })

    const messages = getMessages(BIZ)
    expect(messages).toHaveLength(2)
    expect(messages[0].role).toBe('user')
    expect(messages[1].role).toBe('bot')
  })

  it('persists across "reloads" via localStorage', () => {
    appendMessage(BIZ, { role: 'user', text: 'survives reload', ts: 1 })
    expect(JSON.parse(localStorage.getItem('ra_chats_v2')!)[BIZ]).toHaveLength(1)
  })

  it('removeMessageByTs removes exactly the targeted message', () => {
    appendMessage(BIZ, { role: 'user', text: 'first', ts: 1 })
    appendMessage(BIZ, { role: 'user', text: 'second', ts: 2 })
    removeMessageByTs(BIZ, 1)
    const messages = getMessages(BIZ)
    expect(messages).toHaveLength(1)
    expect(messages[0]).toMatchObject({ text: 'second' })
  })

  it('historyFor maps stored messages to {role, content} chat turns', () => {
    appendMessage(BIZ, { role: 'user', text: 'is it good?', ts: 1 })
    appendMessage(BIZ, {
      role: 'bot',
      ts: 2,
      data: {
        answer: 'yes',
        confidence: 0.9,
        grounded: true,
        warning: null,
        sources: [],
        sentiment_breakdown: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
        themes: {},
      },
    })

    expect(historyFor(BIZ)).toEqual([
      { role: 'user', content: 'is it good?' },
      { role: 'assistant', content: 'yes' },
    ])
  })

  it('historyFor drops a dangling trailing user message (regenerate case)', () => {
    appendMessage(BIZ, { role: 'user', text: 'question', ts: 1 })
    // bot reply for it was just removed (regenerate), leaving a dangling user message
    expect(historyFor(BIZ)).toEqual([])
  })

  it('clearConversation removes all messages for a business', () => {
    appendMessage(BIZ, { role: 'user', text: 'hi', ts: 1 })
    clearConversation(BIZ)
    expect(getMessages(BIZ)).toEqual([])
  })
})
