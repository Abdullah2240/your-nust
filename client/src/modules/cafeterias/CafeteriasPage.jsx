import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../../lib/api.js';
import { CAFETERIAS, FOOD_CATEGORIES } from '../../lib/constants.js';
import { formatDate, formatRs } from '../../lib/format.js';
import Pagination from '../../components/Pagination.jsx';
import { EmptyState, ErrorState, Input, PageHead, Segmented, Select, Spinner, Toolbar } from '../../components/ui.jsx';
import { useApi } from '../requests/useApi.js';
import MenuTable from './MenuTable.jsx';
import './cafeterias.css';

const PRICE_RANGES = [
  { value: '', label: 'Any price' },
  // The API treats both ends as inclusive and prices are whole rupees, so the buckets don't overlap.
  { value: '0-149', label: 'Under Rs 150' },
  { value: '150-300', label: 'Rs 150 to 300' },
  { value: '301-100000', label: 'Above Rs 300' },
];

// The menus are small enough to fetch in one go, so paging happens here: it keeps the "All"
// view from rendering every dish at once (about 330 rows, very long on a phone).
const PAGE_SIZE = 30;

const SORTS = [
  { value: 'price_asc', label: 'Price, low to high' },
  { value: 'price_desc', label: 'Price, high to low' },
];

export default function CafeteriasPage() {
  const [params, setParams] = useSearchParams();

  const caf = params.get('caf') || '';
  const q = params.get('q') || '';
  const price = params.get('price') || '';
  const category = params.get('cat') || '';
  const sort = params.get('sort') || 'price_asc';
  const page = Number(params.get('page')) || 1;

  // Local search text, pushed into the URL after a 250ms pause.
  const [search, setSearch] = useState(q);
  useEffect(() => setSearch(q), [q]);
  // `params` is in the deps on purpose: a filter click while the timer is pending
  // restarts it against the new URL, instead of writing back a stale copy (review on PR #6).
  useEffect(() => {
    if (search === q) return undefined;
    const t = setTimeout(() => update({ q: search }), 250);
    return () => clearTimeout(t);
  }, [search, q, params]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (changes) => {
    const next = new URLSearchParams(params);
    // Any filter change goes back to page 1.
    Object.entries({ page: '', ...changes }).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };

  // A spoken search can set its own limit, such as "under 250", which is not one of the ranges.
  const [, customMax] = price.match(/^0-(\d+)$/) ?? [];
  const priceOptions = customMax && !PRICE_RANGES.some((r) => r.value === price)
    ? [...PRICE_RANGES, { value: price, label: `Up to Rs ${customMax}` }]
    : PRICE_RANGES;

  const [minPrice, maxPrice] = price ? price.split('-') : [];
  const items = useApi(
    () => api.get('/cafeterias/items', { cafeteria: caf, q, category, minPrice, maxPrice, sort }),
    [caf, q, category, price, sort],
  );
  const pages = items.data ? Math.max(Math.ceil(items.data.length / PAGE_SIZE), 1) : 1;
  const current = Math.min(page, pages);
  const pageItems = items.data ? items.data.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE) : [];
  const summary = useApi(() => api.get('/cafeterias/summary'), []);

  // A cafeteria with no dishes has no lastUpdated, so drop the blanks before taking
  // the newest one (review on PR #6).
  const lastUpdated = (() => {
    if (!summary.data) return null;
    const rows = caf ? summary.data.filter((s) => s.cafeteria === caf) : summary.data;
    return rows.map((s) => s.lastUpdated).filter(Boolean).sort().at(-1) ?? null;
  })();

  return (
    <>
      <PageHead place="cafe" toolbar title="Cafeterias" subtitle="Menus and prices across C1 to C3, updated by the cafeteria admin." />
      <Toolbar>
        <Segmented
          label="Cafeteria"
          options={[{ value: '', label: 'All' }, ...CAFETERIAS.map((c) => ({ value: c, label: c }))]}
          value={caf}
          onChange={(v) => update({ caf: v })}
        />
        <Input
          type="search"
          aria-label="Search a dish"
          placeholder="Search a dish"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select aria-label="Price range" value={price} onChange={(e) => update({ price: e.target.value })} options={priceOptions} />
        <Select
          aria-label="Category"
          value={category}
          onChange={(e) => update({ cat: e.target.value })}
          options={[{ value: '', label: 'All categories' }, ...FOOD_CATEGORIES]}
        />
        <Select aria-label="Sort" value={sort} onChange={(e) => update({ sort: e.target.value })} options={SORTS} />
      </Toolbar>
      <div className="wrap body">
        {summary.data && (
          <div className="counters">
            {summary.data.map((s) => (
              <button key={s.cafeteria} type="button" className="counter" aria-pressed={caf === s.cafeteria} onClick={() => update({ caf: caf === s.cafeteria ? '' : s.cafeteria })}>
                <span className="counter-name">{s.cafeteria}</span>
                <span className="meta">{s.itemCount} dishes</span>
                {s.cheapest && <span className="counter-low">{s.cheapest.name}<b className="mono">{formatRs(s.cheapest.price)}</b></span>}
              </button>
            ))}
          </div>
        )}
        {items.loading && !items.data && <Spinner label="Loading menus" />}
        {items.error && <ErrorState error={items.error} onRetry={items.reload} />}
        {items.data && items.data.length === 0 && (
          <EmptyState title="No dishes match">Try a wider price range.</EmptyState>
        )}
        {items.data && items.data.length > 0 && (
          <>
            <p className="count" aria-live="polite">
              {items.loading
                ? 'Loading menus…'
                : `${items.data.length} ${items.data.length === 1 ? 'dish' : 'dishes'} ${caf ? `in ${caf}` : 'across C1 to C3'}`}
            </p>
            {/* The previous results stay while the next ones load, dimmed so they are not read as the new filter's. */}
            <div className={items.loading ? 'stale' : undefined} aria-busy={items.loading}>
              <MenuTable items={pageItems} all={items.data} />
            </div>
            <Pagination page={current} pages={pages} onChange={(p) => { update({ page: String(p) }); window.scrollTo(0, 0); }} />
            {lastUpdated && (
              <p className="meta prices-updated">Prices last updated <span className="mono">{formatDate(lastUpdated)}</span></p>
            )}
          </>
        )}
      </div>
    </>
  );
}
