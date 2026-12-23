import { Fragment } from 'react'

// Matches inline tokens left-to-right without ever parsing or injecting raw HTML:
//   1. Inline code:      `code`
//   2. Bold + italic:    ***text***
//   3. Bold:             **text** or __text__
//   4. Italic:           *text* (single *) or _text_ on word boundaries
const INLINE_TOKEN_REGEX =
  /(`[^`\n]+`|\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|__[^_\n]+__|\*(?!\s)[^*\n]+(?<!\s)\*|(?<!\w)_[^_\n]+_(?!\w))/g

// Matches the exact discount percentage formula with numeric inputs (no eval()).
const DISCOUNT_FORMULA_REGEX =
  /(?:(discount\s*%?\s*=\s*))?(?:\(\s*)?\(\s*₹?\s*([\d,]+(?:\.\d+)?)\s*[-−]\s*₹?\s*([\d,]+(?:\.\d+)?)\s*\)\s*\/\s*\(?\s*₹?\s*([\d,]+(?:\.\d+)?)\s*\)?(?:\s*\))?\s*[*×]\s*100(?:\s*%?)?(?:\s*=\s*[\d.,]+\s*%?)?/gi

// Formats an integer digit string using Indian numbering (3 digits, then pairs of 2).
function toIndianGrouping(digits) {
  const clean = digits.replace(/^0+(?=\d)/, '')
  if (clean.length <= 3) return clean
  const lastThree = clean.slice(-3)
  const rest = clean.slice(0, -3)
  return `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}`
}

function parseNumericToken(raw) {
  const cleaned = String(raw).replace(/,/g, '')
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}

function formatDiscountPercent(value) {
  // Round to 2 decimals and strip unnecessary trailing zeros (15.00 -> "15", 14.50 -> "14.5").
  return Number(value.toFixed(2)).toString()
}

// Safely converts simple LaTeX math notation into readable plain text and evaluates
// complete discount percentage formulas without using eval() or raw HTML.
function formatReadableMath(text) {
  if (!text) return text

  let output = text
    // Unwrap display/inline LaTeX delimiters.
    .replace(/\$\$([\s\S]+?)\$\$/g, '$1')
    .replace(/\\\[([\s\S]+?)\\\]/g, '$1')
    .replace(/\\\(([\s\S]+?)\\\)/g, '$1')
    // Unwrap \text{...} and \mathrm{...}.
    .replace(/\\(?:text|mathrm)\{([^}]*)\}/g, '$1')
    // Convert \frac{numerator}{denominator} to "(numerator) / denominator" (parens only if needed).
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, (_, num, den) => {
      const cleanDen = den.trim()
      const wrappedDen = /[\s+\-−*×/]/.test(cleanDen) ? `(${cleanDen})` : cleanDen
      return `(${num.trim()}) / ${wrappedDen}`
    })
    // Replace common LaTeX operator/symbol escapes.
    .replace(/\\times|\\cdot/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\approx/g, '≈')
    .replace(/\\%/g, '%')

  // Evaluate exact discount formula only when all numeric inputs are present and valid.
  output = output.replace(
    DISCOUNT_FORMULA_REGEX,
    (match, label, rawCombined, rawProposed, rawDenom) => {
      const combined = parseNumericToken(rawCombined)
      const proposed = parseNumericToken(rawProposed)
      const denom = parseNumericToken(rawDenom)

      if (combined === null || proposed === null || denom === null || denom <= 0) {
        return match
      }
      // Only evaluate when the numerator's baseline matches the denominator.
      if (Math.abs(combined - denom) > 1e-9) {
        return match
      }

      const pct = ((combined - proposed) / denom) * 100
      const formattedPct = `${formatDiscountPercent(pct)}%`
      return label ? `Discount: ${formattedPct}` : formattedPct
    }
  )

  return output
}

// Formats INR currency amounts, international comma-grouped numbers, and standalone
// 5+ digit integers using Indian numbering, while avoiding dates, years, identifiers,
// URLs, and decimal fractions.
const INDIAN_NUMBER_REGEX =
  /(₹|Rs\.?\s?)(\d{1,3}(?:,\d{2,3})+|\d+)(\.\d+)?(?![\w])|(?<![\w/.,:-])(\d{1,3}(?:,\d{3})+)(\.\d+)?(?![\w/,:;-]|\.\d)|(?<![\w/.,:-])(\d{5,})(\.\d+)?(?![\w/,:;-]|\.\d)/g

function formatIndianNumbersInText(text) {
  if (!text) return text

  return text.replace(
    INDIAN_NUMBER_REGEX,
    (match, currency, curInt, curDec, intlInt, intlDec, bareInt, bareDec) => {
      if (currency !== undefined) {
        const digits = curInt.replace(/,/g, '')
        return `${currency}${toIndianGrouping(digits)}${curDec || ''}`
      }
      if (intlInt !== undefined) {
        const digits = intlInt.replace(/,/g, '')
        return `${toIndianGrouping(digits)}${intlDec || ''}`
      }
      if (bareInt !== undefined) {
        return `${toIndianGrouping(bareInt)}${bareDec || ''}`
      }
      return match
    }
  )
}

function formatPlainSegment(text) {
  return formatIndianNumbersInText(formatReadableMath(text))
}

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
      parts.push(formatPlainSegment(text.slice(lastIndex, match.index)))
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
          <em>{formatPlainSegment(token.slice(3, -3))}</em>
        </strong>
      )
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      parts.push(
        <strong key={key} className="md-strong">
          {formatPlainSegment(token.slice(2, -2))}
        </strong>
      )
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      parts.push(<em key={key}>{formatPlainSegment(token.slice(1, -1))}</em>)
    } else {
      parts.push(formatPlainSegment(token))
    }

    lastIndex = match.index + token.length
    match = INLINE_TOKEN_REGEX.exec(text)
  }

  if (lastIndex < text.length) {
    parts.push(formatPlainSegment(text.slice(lastIndex)))
  }

  return parts
}

const HEADING_REGEX = /^(#{1,6})\s+(.+)$/
const BULLET_REGEX = /^(\s*)[-*•]\s+(.+)$/
const NUMBERED_REGEX = /^(\s*)(\d+)[.)]\s+(.+)$/
const RULE_REGEX = /^\s*---+\s*$/

function getIndentWidth(leadingWhitespace) {
  return leadingWhitespace.replace(/\t/g, '  ').length
}

// Parses a slice of lines into safe React block elements (supports nested & loose lists).
function parseBlocks(lines, keyPrefix = 'md') {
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
      blocks.push(<hr key={`${keyPrefix}-hr-${i}`} className="md-rule" />)
      i += 1
      continue
    }

    const headingMatch = line.match(HEADING_REGEX)
    if (headingMatch) {
      const level = headingMatch[1].length
      const headingText = headingMatch[2].trim()
      const key = `${keyPrefix}-h-${i}`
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

    const bulletMatch = line.match(BULLET_REGEX)
    const numberedMatch = line.match(NUMBERED_REGEX)

    if (bulletMatch || numberedMatch) {
      const isOrdered = Boolean(numberedMatch)
      const activeRegex = isOrdered ? NUMBERED_REGEX : BULLET_REGEX
      const baseIndent = getIndentWidth((numberedMatch || bulletMatch)[1])
      const startNumber = isOrdered ? Number(numberedMatch[2]) : 1
      const listKey = `${keyPrefix}-${isOrdered ? 'ol' : 'ul'}-${i}`
      const items = []

      while (i < lines.length) {
        const current = lines[i]
        const currentMatch = current.match(activeRegex)

        if (currentMatch && getIndentWidth(currentMatch[1]) === baseIndent) {
          const itemText = isOrdered ? currentMatch[3] : currentMatch[2]
          const childLines = []
          i += 1

          // Collect indented continuation lines and nested lists belonging to this item.
          while (i < lines.length) {
            const nextLine = lines[i]
            if (!nextLine.trim()) {
              // Peek past blank lines to keep loose lists and nested blocks together.
              let peek = i + 1
              while (peek < lines.length && !lines[peek].trim()) {
                peek += 1
              }
              if (peek >= lines.length) {
                i = peek
                break
              }
              const peekLine = lines[peek]
              if (HEADING_REGEX.test(peekLine) || RULE_REGEX.test(peekLine)) {
                i = peek
                break
              }
              const peekIndent = getIndentWidth(peekLine.match(/^\s*/)[0])
              if (peekIndent > baseIndent) {
                childLines.push('')
                i += 1
                continue
              }
              // Same-type item at baseIndent after blank line continues this list.
              const peekSameItem = peekLine.match(activeRegex)
              if (peekSameItem && getIndentWidth(peekSameItem[1]) === baseIndent) {
                i = peek
                break
              }
              i = peek
              break
            }

            if (HEADING_REGEX.test(nextLine) || RULE_REGEX.test(nextLine)) {
              break
            }

            const nextIndent = getIndentWidth(nextLine.match(/^\s*/)[0])
            if (nextIndent > baseIndent) {
              childLines.push(nextLine.slice(Math.min(nextLine.length, baseIndent + 2)))
              i += 1
              continue
            }

            break
          }

          items.push({ text: itemText, childLines })
          continue
        }

        break
      }

      const listChildren = items.map((item, idx) => {
        const itemKey = `${listKey}-li-${idx}`
        return (
          <li key={itemKey} className="md-list-item">
            {renderInline(item.text, itemKey)}
            {item.childLines.length > 0 && (
              <div className="md-list-children">
                {parseBlocks(item.childLines, `${itemKey}-sub`)}
              </div>
            )}
          </li>
        )
      })

      if (isOrdered) {
        blocks.push(
          <ol
            key={listKey}
            className="md-list md-list--numbered"
            start={startNumber !== 1 ? startNumber : undefined}
          >
            {listChildren}
          </ol>
        )
      } else {
        blocks.push(
          <ul key={listKey} className="md-list md-list--bullet">
            {listChildren}
          </ul>
        )
      }
      continue
    }

    // Collect consecutive plain lines into a single paragraph preserving line breaks.
    const paragraphLines = []
    const pKey = `${keyPrefix}-p-${i}`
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

  return blocks
}

// Renders a safe subset of Markdown (headings, bold/italic, inline code, tight/loose/nested
// lists, paragraphs, line breaks, readable math, and Indian number formatting) using pure JSX.
function MarkdownMessage({ content = '' }) {
  if (typeof content !== 'string' || !content.trim()) {
    return null
  }

  const lines = content.replace(/\r\n?/g, '\n').split('\n')
  return <div className="md-content">{parseBlocks(lines)}</div>
}

export default MarkdownMessage
