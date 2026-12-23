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

  it('keeps sequential numbering for tight, loose, nested, and interrupted ordered lists', () => {
    // 1. Loose ordered list with 4 items separated by blank lines
    const looseList = [
      '1. First item',
      '',
      '2. Second item',
      '',
      '3. Third item',
      '',
      '4. Fourth item',
    ].join('\n')

    const { container: looseContainer } = render(<MarkdownMessage content={looseList} />)
    const looseOrdered = looseContainer.querySelectorAll('ol')
    expect(looseOrdered).toHaveLength(1)
    expect(looseOrdered[0].querySelectorAll(':scope > li')).toHaveLength(4)
    expect(looseOrdered[0].getAttribute('start')).toBeNull()

    // 2. Ordered list with indented nested bullets and sub-items stays in one <ol>
    const nestedList = [
      '1. **Morning Combo**',
      '   - Cappuccino + Croissant',
      '   - Proposed discount: 15%',
      '',
      '2. **Afternoon Combo**',
      '   - Latte + Brownie',
      '',
      '3. **Tea Classic**',
      '   - Masala Chai + Banana Bread',
      '',
      '4. **Cold Refresh**',
      '   - Cold Brew + Veg Sandwich',
    ].join('\n')

    const { container: nestedContainer } = render(<MarkdownMessage content={nestedList} />)
    const nestedOrdered = nestedContainer.querySelectorAll('ol')
    expect(nestedOrdered).toHaveLength(1)
    expect(nestedOrdered[0].querySelectorAll(':scope > li')).toHaveLength(4)
    expect(nestedContainer.querySelectorAll('ul')).toHaveLength(4)

    // 3. Interrupted ordered list resumes with explicit start attribute
    const interrupted = [
      '1. First item',
      'Summary note.',
      '4. Fourth item',
    ].join('\n')

    const { container: interruptedContainer } = render(<MarkdownMessage content={interrupted} />)
    const lists = interruptedContainer.querySelectorAll('ol')
    expect(lists).toHaveLength(2)
    expect(lists[1]).toHaveAttribute('start', '4')
  })

  it('evaluates complete discount formulas safely and leaves incomplete formulas readable', () => {
    const completeFormula = [
      'Plain: discount % = ((400 - 340) / 400) * 100',
      'Currency: ((₹350 - ₹299) / ₹350) × 100',
      'LaTeX: $$\\text{discount \\%} = \\frac{400 - 340}{400} \\times 100$$',
    ].join('\n')

    const { container } = render(<MarkdownMessage content={completeFormula} />)
    expect(container.textContent).toContain('Plain: Discount: 15%')
    expect(container.textContent).toContain('Currency: 14.57%')
    expect(container.textContent).toContain('LaTeX: Discount: 15%')
    expect(container.textContent).not.toContain('\\frac')
    expect(container.textContent).not.toContain('$$')
    expect(container.textContent).not.toContain('\\text')

    // Symbolic / incomplete formula must NOT invent missing values
    const incomplete =
      'Formula: discount % = ((combined individual price - proposed combo price) / combined individual price) * 100'
    const { container: incompleteContainer } = render(<MarkdownMessage content={incomplete} />)
    expect(incompleteContainer.textContent).toContain('combined individual price')
    expect(incompleteContainer.textContent).not.toContain('NaN')

    // Zero denominator must NOT evaluate to NaN/Infinity
    const zeroDenom = 'discount % = ((0 - 0) / 0) * 100'
    const { container: zeroContainer } = render(<MarkdownMessage content={zeroDenom} />)
    expect(zeroContainer.textContent).not.toContain('NaN')
    expect(zeroContainer.textContent).not.toContain('Infinity')
  })

  it('standardises numbers to Indian numbering without corrupting dates, years, identifiers, or code', () => {
    const sample = [
      'Thousands: 1,234 and 12345',
      'Lakhs: 1234567 and 1,234,567',
      'Crores: ₹12345678 and ₹12,345,678.50',
      'Safe: 2026-11-30, year 2026, order_12345, SKU-123456, 15.25%, `1234567`',
      'Trailing period: Sold 1234567.',
    ].join('\n')

    const { container } = render(<MarkdownMessage content={sample} />)
    expect(container.textContent).toContain('Thousands: 1,234 and 12,345')
    expect(container.textContent).toContain('Lakhs: 12,34,567 and 12,34,567')
    expect(container.textContent).toContain('Crores: ₹1,23,45,678 and ₹1,23,45,678.50')
    expect(container.textContent).toContain('2026-11-30')
    expect(container.textContent).toContain('year 2026')
    expect(container.textContent).toContain('order_12345')
    expect(container.textContent).toContain('SKU-123456')
    expect(container.textContent).toContain('15.25%')
    expect(screen.getByText('1234567').tagName).toBe('CODE')
    expect(container.textContent).toContain('Sold 12,34,567.')
  })
})
