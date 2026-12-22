import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import MarkdownMessage from '../MarkdownMessage'

describe('MarkdownMessage', () => {
  it('renders headings, bold, italic, inline code, numbered lists, bullet lists, and paragraphs', () => {
    const sample = [
      '### Category Revenue Breakdown',
      'Here is your **summary** with *highlights* and `total_revenue`:',
      '',
      '1. **Coffee** — ₹6,25,31,260 (56.0%)',
      '2. **Food** — ₹1,84,96,380 (16.6%)',
      '',
      '- Focus on *high-margin* drinks',
      '- Review **Bakery** volume',
    ].join('\n')

    const { container } = render(<MarkdownMessage content={sample} />)

    expect(screen.getByRole('heading', { name: 'Category Revenue Breakdown' })).toBeInTheDocument()
    expect(screen.getByText('summary').tagName).toBe('STRONG')
    expect(screen.getByText('highlights').tagName).toBe('EM')
    expect(screen.getByText('total_revenue').tagName).toBe('CODE')

    // Underscores inside identifiers must NOT trigger italic
    expect(container.querySelector('em')?.textContent).toBe('highlights')

    const ordered = container.querySelector('ol')
    expect(ordered).not.toBeNull()
    expect(ordered.querySelectorAll('li')).toHaveLength(2)
    expect(screen.getByText('Coffee').tagName).toBe('STRONG')

    const unordered = container.querySelector('ul')
    expect(unordered).not.toBeNull()
    expect(unordered.querySelectorAll('li')).toHaveLength(2)

    // Raw markdown markers must not appear in rendered text
    expect(container.textContent).not.toContain('###')
    expect(container.textContent).not.toContain('**')
  })

  it('preserves line breaks inside a paragraph', () => {
    const { container } = render(<MarkdownMessage content={'First line\nSecond line'} />)
    expect(container.querySelectorAll('br')).toHaveLength(1)
  })

  it('renders raw HTML safely as plain text without executing or injecting elements', () => {
    const { container } = render(
      <MarkdownMessage content={'Hello <script>alert(1)</script> **safe**'} />
    )
    expect(container.querySelector('script')).toBeNull()
    expect(container.textContent).toContain('<script>alert(1)</script>')
    expect(screen.getByText('safe').tagName).toBe('STRONG')
  })

  it('handles empty or non-string content safely', () => {
    const { container } = render(<MarkdownMessage content="   " />)
    expect(container.firstChild).toBeNull()
  })
})
