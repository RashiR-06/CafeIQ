import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import MenuItemsPage from '../MenuItemsPage'

const SAMPLE_CATEGORIES = [
  {
    category: 'Coffee',
    units_sold: 100,
    total_revenue: 20000,
    revenue_share: 50,
    average_selling_price: 200,
  },
  {
    category: 'Bakery',
    units_sold: 80,
    total_revenue: 12000,
    revenue_share: 30,
    average_selling_price: 150,
  },
  {
    category: 'Tea',
    units_sold: 80,
    total_revenue: 8000,
    revenue_share: 20,
    average_selling_price: 100,
  },
]

const SAMPLE_ITEMS = [
  {
    item: 'Cappuccino',
    category: 'Coffee',
    units_sold: 60,
    total_revenue: 12000,
    revenue_share: 30,
    average_selling_price: 200,
  },
  {
    item: 'Cold Brew',
    category: 'Coffee',
    units_sold: 40,
    total_revenue: 8000,
    revenue_share: 20,
    average_selling_price: 200,
  },
  {
    item: 'Croissant',
    category: 'Bakery',
    units_sold: 80,
    total_revenue: 12000,
    revenue_share: 30,
    average_selling_price: 150,
  },
  {
    item: 'Masala Chai',
    category: 'Tea',
    units_sold: 80,
    total_revenue: 8000,
    revenue_share: 20,
    average_selling_price: 100,
  },
]

describe('MenuItemsPage', () => {
  it('renders category summary chips with totals, shares, units, and proportional bars', () => {
    render(
      <MenuItemsPage
        categories={SAMPLE_CATEGORIES}
        items={SAMPLE_ITEMS}
        dateRangeLabel="2026-10-01 to 2026-11-30"
        outletLabel="All Outlets"
      />
    )

    expect(screen.getByText('4 items')).toBeInTheDocument()
    const chipGroup = screen.getByRole('group', { name: /Filter items by category/i })
    const allChip = within(chipGroup).getByRole('button', { name: /All Categories/i })
    const coffeeChip = within(chipGroup).getByRole('button', { name: /Coffee/i })
    const bakeryChip = within(chipGroup).getByRole('button', { name: /Bakery/i })
    const teaChip = within(chipGroup).getByRole('button', { name: /Tea/i })

    expect(allChip).toHaveAttribute('aria-pressed', 'true')
    expect(allChip).toHaveTextContent('₹40,000')
    expect(allChip).toHaveTextContent('260 units sold')
    expect(allChip).toHaveTextContent('100.0%')

    expect(coffeeChip).toHaveTextContent('₹20,000')
    expect(coffeeChip).toHaveTextContent('50.0%')
    expect(coffeeChip.querySelector('.menu-chip-bar-fill')).toHaveStyle({ width: '100%' })
    expect(bakeryChip.querySelector('.menu-chip-bar-fill')).toHaveStyle({ width: '60%' })
    expect(teaChip.querySelector('.menu-chip-bar-fill')).toHaveStyle({ width: '40%' })
  })

  it('filters by category card, toggles off on re-click, resets via All Categories, and renders no category dropdown', () => {
    render(<MenuItemsPage categories={SAMPLE_CATEGORIES} items={SAMPLE_ITEMS} />)

    // Redundant category dropdown must not be rendered
    expect(screen.queryByLabelText('Category')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: /category/i })).not.toBeInTheDocument()

    const chipGroup = screen.getByRole('group', { name: /Filter items by category/i })
    const allChip = within(chipGroup).getByRole('button', { name: /All Categories/i })
    const coffeeChip = within(chipGroup).getByRole('button', { name: /Coffee/i })
    const teaChip = within(chipGroup).getByRole('button', { name: /Tea/i })

    // Select Coffee via card -> table filters & card reflects active state
    fireEvent.click(coffeeChip)
    expect(coffeeChip).toHaveAttribute('aria-pressed', 'true')
    expect(allChip).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Showing 2 of 4 items')).toBeInTheDocument()
    expect(screen.getByText('Cappuccino')).toBeInTheDocument()
    expect(screen.getByText('Cold Brew')).toBeInTheDocument()
    expect(screen.queryByText('Croissant')).not.toBeInTheDocument()

    // Clicking the already-selected category card resets to All Categories
    fireEvent.click(coffeeChip)
    expect(coffeeChip).toHaveAttribute('aria-pressed', 'false')
    expect(allChip).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Showing 4 of 4 items')).toBeInTheDocument()

    // Select Tea, then reset via All Categories card
    fireEvent.click(teaChip)
    expect(teaChip).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Showing 1 of 4 items')).toBeInTheDocument()
    expect(screen.getByText('Masala Chai')).toBeInTheDocument()

    fireEvent.click(allChip)
    expect(allChip).toHaveAttribute('aria-pressed', 'true')
    expect(teaChip).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Showing 4 of 4 items')).toBeInTheDocument()
  })

  it('keeps search working alongside category card selection', () => {
    render(<MenuItemsPage categories={SAMPLE_CATEGORIES} items={SAMPLE_ITEMS} />)

    const chipGroup = screen.getByRole('group', { name: /Filter items by category/i })
    const coffeeChip = within(chipGroup).getByRole('button', { name: /Coffee/i })
    const searchInput = screen.getByPlaceholderText(/Search by item or category/i)

    fireEvent.click(coffeeChip)
    fireEvent.change(searchInput, { target: { value: 'cold' } })
    expect(screen.getByText('Showing 1 of 4 items')).toBeInTheDocument()
    expect(screen.getByText('Cold Brew')).toBeInTheDocument()
    expect(screen.queryByText('Cappuccino')).not.toBeInTheDocument()

    // Clearing search keeps Coffee category active
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(coffeeChip).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Showing 2 of 4 items')).toBeInTheDocument()
  })

  it('searches by item name or category, clears search, and handles no-match state', () => {
    render(<MenuItemsPage categories={SAMPLE_CATEGORIES} items={SAMPLE_ITEMS} />)

    const searchInput = screen.getByPlaceholderText(/Search by item or category/i)

    // Search by item name
    fireEvent.change(searchInput, { target: { value: 'croiss' } })
    expect(screen.getByText('Showing 1 of 4 items')).toBeInTheDocument()
    expect(screen.getByText('Croissant')).toBeInTheDocument()

    // Search by category name
    fireEvent.change(searchInput, { target: { value: 'coffee' } })
    expect(screen.getByText('Showing 2 of 4 items')).toBeInTheDocument()

    // Clear button resets search
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(searchInput).toHaveValue('')
    expect(screen.getByText('Showing 4 of 4 items')).toBeInTheDocument()

    // No-match state with inline reset
    fireEvent.change(searchInput, { target: { value: 'espresso tonic' } })
    expect(screen.getByText('Showing 0 of 4 items')).toBeInTheDocument()
    expect(
      screen.getByText(/No items match your current search or category filter/i)
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Clear search & category/i }))
    expect(screen.getByText('Showing 4 of 4 items')).toBeInTheDocument()
  })

  it('sorts columns ascending and descending with accessible aria-sort', () => {
    render(<MenuItemsPage categories={SAMPLE_CATEGORIES} items={SAMPLE_ITEMS} />)

    const table = screen.getByRole('table')
    const revenueHeader = screen.getByRole('columnheader', { name: /Revenue/i })
    const itemHeader = screen.getByRole('columnheader', { name: /^Item/i })
    const priceHeader = screen.getByRole('columnheader', { name: /Average Selling Price/i })

    // Default sort is Revenue descending
    expect(revenueHeader).toHaveAttribute('aria-sort', 'descending')
    expect(itemHeader).toHaveAttribute('aria-sort', 'none')

    // Click Item -> ascending A-Z
    fireEvent.click(within(itemHeader).getByRole('button'))
    expect(itemHeader).toHaveAttribute('aria-sort', 'ascending')
    expect(revenueHeader).toHaveAttribute('aria-sort', 'none')
    let bodyRows = within(table).getAllByRole('row').slice(1)
    expect(within(bodyRows[0]).getByText('Cappuccino')).toBeInTheDocument()
    expect(within(bodyRows[3]).getByText('Masala Chai')).toBeInTheDocument()

    // Click Item again -> descending Z-A
    fireEvent.click(within(itemHeader).getByRole('button'))
    expect(itemHeader).toHaveAttribute('aria-sort', 'descending')
    bodyRows = within(table).getAllByRole('row').slice(1)
    expect(within(bodyRows[0]).getByText('Masala Chai')).toBeInTheDocument()

    // Click Average Selling Price -> descending highest price first, then toggle ascending
    fireEvent.click(within(priceHeader).getByRole('button'))
    expect(priceHeader).toHaveAttribute('aria-sort', 'descending')
    bodyRows = within(table).getAllByRole('row').slice(1)
    expect(within(bodyRows[3]).getByText('Masala Chai')).toBeInTheDocument()

    fireEvent.click(within(priceHeader).getByRole('button'))
    expect(priceHeader).toHaveAttribute('aria-sort', 'ascending')
    bodyRows = within(table).getAllByRole('row').slice(1)
    expect(within(bodyRows[0]).getByText('Masala Chai')).toBeInTheDocument()
  })

  it('renders empty state when no categories or items exist', () => {
    render(<MenuItemsPage categories={[]} items={[]} />)
    expect(screen.getByText(/No menu sales found for this period/i)).toBeInTheDocument()
  })

  it('renders loading, full error with retry, and partial error with retry states', () => {
    const onRetry = vi.fn()

    const { rerender } = render(
      <MenuItemsPage categories={SAMPLE_CATEGORIES} items={SAMPLE_ITEMS} loading />
    )
    expect(screen.getByText(/Loading menu analytics/i)).toBeInTheDocument()

    // Full failure
    rerender(
      <MenuItemsPage
        categories={[]}
        items={[]}
        errors={[{ key: 'items', label: 'Top Items', message: 'Backend unreachable.' }]}
        onRetry={onRetry}
      />
    )
    expect(screen.getByText(/Unable to load menu data/i)).toBeInTheDocument()
    expect(screen.getByText('Backend unreachable.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalledTimes(1)

    // Partial failure (items succeeded, categories failed)
    rerender(
      <MenuItemsPage
        categories={[]}
        items={SAMPLE_ITEMS}
        errors={[{ key: 'categories', label: 'Categories', message: 'Categories failed.' }]}
        onRetry={onRetry}
      />
    )
    expect(screen.getByText(/Some menu sections could not be loaded/i)).toBeInTheDocument()
    expect(screen.getByText(/Failed sections: Categories/i)).toBeInTheDocument()
    expect(screen.getByText('Cappuccino')).toBeInTheDocument()
  })

  it('calls shared date, outlet, and reset filter callbacks', () => {
    const onDateRangeChange = vi.fn()
    const onOutletChange = vi.fn()
    const onResetFilters = vi.fn()

    render(
      <MenuItemsPage
        categories={SAMPLE_CATEGORIES}
        items={SAMPLE_ITEMS}
        dateRange="30d"
        onDateRangeChange={onDateRangeChange}
        selectedOutlet="Bandra"
        onOutletChange={onOutletChange}
        availableOutlets={['Bandra', 'Indiranagar']}
        dateBoundsReady
        onResetFilters={onResetFilters}
      />
    )

    fireEvent.change(screen.getByLabelText('Date range'), { target: { value: '90d' } })
    expect(onDateRangeChange).toHaveBeenCalledWith('90d')

    fireEvent.change(screen.getByLabelText('Outlet'), { target: { value: 'Indiranagar' } })
    expect(onOutletChange).toHaveBeenCalledWith('Indiranagar')

    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }))
    expect(onResetFilters).toHaveBeenCalledTimes(1)
  })
})
