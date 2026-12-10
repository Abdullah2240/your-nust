import { formatItemPrice } from '../../lib/format.js';

// Results table. Below 720px the rows become stacked cards (see cafeterias.css).
export default function MenuTable({ items }) {
  const priced = items.filter((i) => !i.marketRate);
  const cheapestPrice = Math.min(...priced.map((i) => i.price));
  const markCheapest = priced.length > 1;
  let marked = false;

  return (
    <table className="table menu-table">
      <thead>
        <tr><th>Dish</th><th>Cafeteria</th><th>Category</th><th>Price</th></tr>
      </thead>
      <tbody>
        {items.map((item) => {
          const cheapest = markCheapest && !marked && !item.marketRate && item.price === cheapestPrice;
          if (cheapest) marked = true;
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
