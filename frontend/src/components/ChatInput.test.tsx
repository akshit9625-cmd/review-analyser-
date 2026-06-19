import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChatInput } from './ChatInput'

describe('ChatInput', () => {
  it('sends on Enter and clears the input', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn()
    render(<ChatInput disabled={false} isSending={false} onSend={onSend} />)

    const textarea = screen.getByRole('textbox')
    await user.type(textarea, 'Is this worth buying?')
    await user.keyboard('{Enter}')

    expect(onSend).toHaveBeenCalledWith('Is this worth buying?')
    expect(textarea).toHaveValue('')
  })

  it('inserts a newline on Shift+Enter instead of sending', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn()
    render(<ChatInput disabled={false} isSending={false} onSend={onSend} />)

    const textarea = screen.getByRole('textbox')
    await user.type(textarea, 'line one')
    await user.keyboard('{Shift>}{Enter}{/Shift}')
    await user.type(textarea, 'line two')

    expect(onSend).not.toHaveBeenCalled()
    expect(textarea).toHaveValue('line one\nline two')
  })

  it('does not send an empty/whitespace-only message', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn()
    render(<ChatInput disabled={false} isSending={false} onSend={onSend} />)

    await user.type(screen.getByRole('textbox'), '   ')
    await user.keyboard('{Enter}')

    expect(onSend).not.toHaveBeenCalled()
  })

  it('disables the textarea and send button when disabled', () => {
    render(<ChatInput disabled={true} isSending={false} onSend={vi.fn()} />)
    expect(screen.getByRole('textbox')).toBeDisabled()
    expect(screen.getByRole('button', { name: /send/i })).toBeDisabled()
  })
})
