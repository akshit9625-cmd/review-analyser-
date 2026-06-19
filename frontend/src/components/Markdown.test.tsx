import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Markdown } from './Markdown'

describe('Markdown', () => {
  it('renders basic formatting', () => {
    render(<Markdown text={'**bold** and *italic*\n\n- one\n- two'} />)
    expect(screen.getByText('bold').tagName).toBe('STRONG')
    expect(screen.getByText('italic').tagName).toBe('EM')
    expect(screen.getByText('one').closest('li')).not.toBeNull()
  })

  it('does not execute or render raw HTML embedded in review/answer text', () => {
    const malicious = 'Great product <img src=x onerror="window.__pwned__=true">'
    const { container } = render(<Markdown text={malicious} />)

    // react-markdown treats this as literal text, not markup — no <img> in the DOM.
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('<img')
    expect((window as unknown as { __pwned__?: boolean }).__pwned__).toBeUndefined()
  })

  it('does not render a <script> tag embedded in text as an executable element', () => {
    const malicious = 'click here <script>window.__pwned__=true</script>'
    const { container } = render(<Markdown text={malicious} />)

    expect(container.querySelector('script')).toBeNull()
    expect((window as unknown as { __pwned__?: boolean }).__pwned__).toBeUndefined()
  })
})
