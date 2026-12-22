import { Fragment } from 'react'

// Matches inline tokens left-to-right without ever parsing or injecting raw HTML:
//   1. Inline code:      `code`
//   2. Bold + italic:    ***text***
//   3. Bold:             **text** or __text__
//   4. Italic:           *text* (single *) or _text_ on word boundaries
const INLINE_TOKEN_REGEX =
  /(`[^`\n]+`|\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|(?<!\w)_[^_\n]+_(?!\w))/g

// Converts inline Markdown syntax into safe React elements (never dangerouslySetInnerHTML).
function renderInline(text, keyPrefix) {
  if (!text) return null

  const parts = []
  let lastIndex = 0
  let matchIndex = 0

  INLINE_TOKEN_REGEX.lastIndex = 0
  let match = INLINE_TOKEN_REGEX.exec(text)

  while (match !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }

    const token = match[0]
    const key = `${keyPrefix}-${matchIndex++}`

    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={key} className="md-code">
          {token.slice(1, -1)}
        </code>
      )
    } else if (token.startsWith('***') && token.endsWith('***')) {
      parts.push(
        <strong key={key}>
          <em>{token.slice(3, -3)}</em>
        </strong>
      )
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      parts.push(
        <strong key={key} className="md-strong">
          {token.slice(2, -2)}
        </strong>
      )
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      parts.push(<em key={key}>{token.slice(1, -1)}</em>)
    } else {
      parts.push(token)
    }

    lastIndex = match.index + token.length
    match = INLINE_TOKEN_REGEX.exec(text)
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }

  return parts
}

const HEADING_REGEX = /^(#{1,6})\s+(.+)$/
const BULLET_REGEX = /^\s*[-*•]\s+(.+)$/
const NUMBERED_REGEX = /^\s*\d+[.)]\s+(.+)$/
const RULE_REGEX = /^\s*---+\s*$/

// Renders a safe subset of Markdown (headings, bold/italic, inline code, lists,
// paragraphs, line breaks, and horizontal rules) using pure React JSX elements.
function MarkdownMessage({ content = '' }) {
  if (typeof content !== 'string' || !content.trim()) {
    return null
  }

  const lines = content.replace(/\r\n?/g, '\n').split('\n')
  const blocks = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    if (RULE_REGEX.test(line)) {
      blocks.push(<hr key={`hr-${i}`} className="md-rule" />)
      i += 1
      continue
    }

    const headingMatch = line.match(HEADING_REGEX)
    if (headingMatch) {
      const level = headingMatch[1].length
      const headingText = headingMatch[2].trim()
      const key = `h-${i}`
      // Map headings to h3/h4 so the page keeps a single semantic h1.
      if (level <= 2) {
        blocks.push(
          <h3 key={key} className="md-heading md-heading--lg">
            {renderInline(headingText, key)}
          </h3>
        )
      } else {
        blocks.push(
          <h4 key={key} className="md-heading md-heading--sm">
            {renderInline(headingText, key)}
          </h4>
        )
      }
      i += 1
      continue
    }

    if (BULLET_REGEX.test(line)) {
      const items = []
      const listKey = `ul-${i}`
      while (i < lines.length) {
        const match = lines[i].match(BULLET_REGEX)
        if (!match) break
        items.push(match[1])
        i += 1
      }
      blocks.push(
        <ul key={listKey} className="md-list md-list--bullet">
          {items.map((itemText, idx) => (
            <li key={`${listKey}-li-${idx}`} className="md-list-item">
              {renderInline(itemText, `${listKey}-li-${idx}`)}
            </li>
          ))}
        </ul>
      )
      continue
    }

    if (NUMBERED_REGEX.test(line)) {
      const items = []
      const listKey = `ol-${i}`
      while (i < lines.length) {
        const match = lines[i].match(NUMBERED_REGEX)
        if (!match) break
        items.push(match[1])
        i += 1
      }
      blocks.push(
        <ol key={listKey} className="md-list md-list--numbered">
          {items.map((itemText, idx) => (
            <li key={`${listKey}-li-${idx}`} className="md-list-item">
              {renderInline(itemText, `${listKey}-li-${idx}`)}
            </li>
          ))}
        </ol>
      )
      continue
    }

    // Collect consecutive plain lines into a single paragraph preserving line breaks.
    const paragraphLines = []
    const pKey = `p-${i}`
    while (i < lines.length) {
      const current = lines[i]
      if (
        !current.trim() ||
        HEADING_REGEX.test(current) ||
        BULLET_REGEX.test(current) ||
        NUMBERED_REGEX.test(current) ||
        RULE_REGEX.test(current)
      ) {
        break
      }
      paragraphLines.push(current)
      i += 1
    }

    blocks.push(
      <p key={pKey} className="md-paragraph">
        {paragraphLines.map((pLine, idx) => (
          <Fragment key={`${pKey}-l-${idx}`}>
            {idx > 0 && <br />}
            {renderInline(pLine, `${pKey}-l-${idx}`)}
          </Fragment>
        ))}
      </p>
    )
  }

  return <div className="md-content">{blocks}</div>
}

export default MarkdownMessage
