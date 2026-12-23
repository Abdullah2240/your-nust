import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { api } from '../../lib/api.js';
import { LOST_CATEGORIES } from '../../lib/constants.js';
import { useAuthGate } from '../../auth/useAuthGate.js';
import Pagination from '../../components/Pagination.jsx';
import { Button, EmptyState, ErrorState, Input, PageHead, Segmented, Select, Spinner, Toolbar } from '../../components/ui.jsx';
import { useApi } from '../requests/useApi.js';
import LostItemCard from './LostItemCard.jsx';
import './lostfound.css';

const STATUSES = [
  { value: 'Open', label: 'Open only' },
  { value: 'Resolved', label: 'Resolved' },
  { value: 'Any', label: 'Any status' },
];

export default function LostFoundBrowse() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const gate = useAuthGate();

  const type = params.get('type') || '';
  const category = params.get('cat') || '';
  const status = params.get('status') || 'Open';
  const q = params.get('q') || '';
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

  // Any filter change goes back to page 1.
  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries({ page: '', ...changes }).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };

  const { data, error, loading, reload } = useApi(
    () => api.get('/lost-found', { type, category, status, q, page }),
    [type, category, status, q, page],
  );

  return (
    <>
      <PageHead place="court" toolbar
        title="Lost & Found"
        subtitle="Things lost and found around the H-12 campus. Listings go live as soon as you post them."
        actions={(
          <Button variant="primary" onClick={() => gate('post a listing', () => navigate('/lost-found/new'))}>
            Post a listing
          </Button>
        )}
      />
      <Toolbar>
        <Input
          type="search"
          aria-label="Search items or places"
          placeholder="Search items or places"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Segmented
          label="Type"
          options={[{ value: '', label: 'All' }, { value: 'Lost', label: 'Lost' }, { value: 'Found', label: 'Found' }]}
          value={type}
          onChange={(v) => update({ type: v })}
        />
        <Select
          aria-label="Category"
          value={category}
          onChange={(e) => update({ cat: e.target.value })}
          options={[{ value: '', label: 'All categories' }, ...LOST_CATEGORIES]}
        />
        <Select aria-label="Status" value={status} onChange={(e) => update({ status: e.target.value })} options={STATUSES} />
      </Toolbar>
      <div className="wrap body">
        {error && <ErrorState error={error} onRetry={reload} />}
        {!error && loading && !data && <Spinner label="Loading listings" />}
        {data && (
          <>
            <p className="count" aria-live="polite">
              {data.total} {data.total === 1 ? 'listing' : 'listings'}
              {status === 'Open' ? ' open' : ''}
              {type ? ` marked ${type.toLowerCase()}` : ''}
            </p>
            {data.items.length === 0 ? (
              <EmptyState title="No listings match.">
                Try another word, or include resolved listings in the status filter.
              </EmptyState>
            ) : (
              <>
                <div className="grid">
                  {data.items.map((item) => <LostItemCard key={item.id} item={item} />)}
                </div>
                <Pagination page={data.page} pages={data.pages} onChange={(p) => update({ page: String(p) })} />
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
