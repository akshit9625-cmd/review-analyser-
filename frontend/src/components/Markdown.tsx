import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/**
 * Renders LLM answer text as markdown. react-markdown parses to a syntax
 * tree and renders React elements directly — it does NOT interpret raw
 * HTML in the source by default, so unlike a hand-rolled
 * escape-then-regex-replace approach, there's no way for review/answer
 * text to inject markup here.
 */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="answer-prose text-sm leading-relaxed text-text">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  )
}
