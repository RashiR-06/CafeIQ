import { formatINR, formatNumber } from '../../utils/formatters'
import './TopItemsTable.css'

// Renders pre-aggregated item rows from /sales/items (already ranked by revenue descending).
function TopItemsTable({ items = [] }) {
  const rows = Array.isArray(items)
    ? items.filter((entry) => entry && typeof entry.item === 'string')
    : []

  return (
    <article className="top-items-card" aria-labelledby="top-items-title">
      <div className="top-items-header">
        <div>
          <h3 id="top-items-title" className="top-items-title">
            Top-Selling Items
          </h3>
          <p className="top-items-subtitle">Ranked by total revenue</p>
        </div>
        <span className="top-items-tag">INR</span>
      </div>

      {rows.length === 0 ? (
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
              {rows.map((entry, index) => (
                <tr key={`${entry.item}-${entry.category ?? index}`}>
                  <td>
                    <div className="top-items-name">
                      <span className="top-items-rank" aria-hidden="true">
                        {index + 1}
                      </span>
                      <span>{entry.item}</span>
                    </div>
                  </td>
                  <td>
                    <span className="top-items-category">{entry.category || '—'}</span>
                  </td>
                  <td className="align-right numeric-cell">
                    {formatNumber(entry.units_sold)}
                  </td>
                  <td className="align-right numeric-cell top-items-revenue">
                    {formatINR(entry.total_revenue)}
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
