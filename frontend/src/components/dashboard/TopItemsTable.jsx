import { formatINR, formatNumber } from '../../utils/formatters'
import './TopItemsTable.css'

// Aggregates quantities and revenue by menu item, sorted by revenue (highest first).
function buildTopItems(salesRows) {
  if (!Array.isArray(salesRows) || salesRows.length === 0) return []
  const byItem = {}

  for (const row of salesRows) {
    if (!byItem[row.item]) {
      byItem[row.item] = {
        item: row.item,
        category: row.category,
        qty: 0,
        revenue: 0,
      }
    }
    byItem[row.item].qty += row.qty
    byItem[row.item].revenue += row.revenue
  }

  return Object.values(byItem).sort((a, b) => {
    if (b.revenue !== a.revenue) return b.revenue - a.revenue
    return b.qty - a.qty
  })
}

function TopItemsTable({ salesRows = [], isMockData = false }) {
  const items = buildTopItems(salesRows)

  return (
    <article className="top-items-card" aria-labelledby="top-items-title">
      <div className="top-items-header">
        <div>
          <h3 id="top-items-title" className="top-items-title">
            Top-Selling Items
          </h3>
          <p className="top-items-subtitle">
            {isMockData
              ? 'Ranked by revenue from illustrative sample rows'
              : 'Ranked by total revenue'}
          </p>
        </div>
        <span className="top-items-tag">INR</span>
      </div>

      {items.length === 0 ? (
        <div className="top-items-empty">No sales data available for top-selling items.</div>
      ) : (
        <div className="top-items-table-wrap">
          <table className="top-items-table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Category</th>
                <th scope="col" className="align-right">
                  Qty Sold
                </th>
                <th scope="col" className="align-right">
                  Revenue
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((entry, index) => (
                <tr key={entry.item}>
                  <td>
                    <div className="top-items-name">
                      <span className="top-items-rank" aria-hidden="true">
                        {index + 1}
                      </span>
                      <span>{entry.item}</span>
                    </div>
                  </td>
                  <td>
                    <span className="top-items-category">{entry.category}</span>
                  </td>
                  <td className="align-right numeric-cell">{formatNumber(entry.qty)}</td>
                  <td className="align-right numeric-cell top-items-revenue">
                    {formatINR(entry.revenue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  )
}

export default TopItemsTable
