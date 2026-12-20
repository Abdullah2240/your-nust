import { formatItemPrice } from '../../lib/format.js';

// Results table. Below 720px the rows become stacked cards (see cafeterias.css).
// `items` is the page being shown; `all` is every result, so the cheapest dish is marked
// once across all pages, not once per page.
export default function MenuTable({ items, all = items }) {
  const priced = all.filter((i) => !i.marketRate);
  const cheapestPrice = Math.min(...priced.map((i) => i.price));
  const cheapestId = priced.length > 1 ? priced.find((i) => i.price === cheapestPrice).id : null;

  return (
    <table className="table menu-table">
      <thead>
        <tr><th>Dish</th><th>Cafeteria</th><th>Category</th><th>Price</th></tr>
      </thead>
      <tbody>
        {items.map((item) => {
          const cheapest = item.id === cheapestId;
          return (
            <tr key={item.id} className={cheapest ? 'cheapest' : undefined}>
              <td data-label="Dish">{item.name}</td>
              <td data-label="Cafeteria">{item.cafeteria}</td>
              <td data-label="Category">{item.category}</td>
              <td data-label="Price" className="mono">{formatItemPrice(item)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
