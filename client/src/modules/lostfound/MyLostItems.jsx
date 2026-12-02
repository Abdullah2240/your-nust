import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api.js';
import { formatDate } from '../../lib/format.js';
import Modal from '../../components/Modal.jsx';
import Pagination from '../../components/Pagination.jsx';
import { useToast } from '../../components/Toast.jsx';
import { Button, Card, Chip, EmptyState, ErrorState, Spinner, StatusDot } from '../../components/ui.jsx';
import { useApi } from '../requests/useApi.js';
import './lostfound.css';

export default function MyLostItems() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(() => api.get('/lost-found/mine', { page }), [page]);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  const resolve = async (item) => {
    setBusy(true);
    try {
      await api.patch(`/lost-found/${item.id}/resolve`);
      toast(`${item.itemName} is marked as resolved.`);
      reload();
    } catch (err) {
      toast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.del(`/lost-found/${confirm.id}`);
      toast(`${confirm.itemName} deleted.`);
      setConfirm(null);
      // Deleting the only row on page 2 would otherwise show the "nothing yet" empty
      // state on an empty page (review on PR #6).
      if (data.items.length === 1 && page > 1) setPage(page - 1);
      else reload();
    } catch (err) {
      toast(err.message);
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <Spinner label="Loading your listings" />;
  if (data.items.length === 0) {
    return (
      <EmptyState title="You haven't posted anything yet.">
        <Button as={Link} to="/lost-found/new" variant="tertiary">Post a listing</Button>
      </EmptyState>
    );
  }

  return (
    <>
      <div className="stack">
        {data.items.map((item) => (
          <Card key={item.id} className="my-lost-row">
            <div className="row between">
              <Link className="lost-title" to={`/lost-found/${item.id}`}>{item.itemName}</Link>
              <div className="row">
                {item.isRemoved && <StatusDot status="rejected" label="Removed by a moderator" />}
                <StatusDot status={item.status} />
              </div>
            </div>
            <div className="row between">
              <span className="meta">
                <Chip>{item.type}</Chip> {item.location} · posted <span className="mono">{formatDate(item.createdAt)}</span>
              </span>
              <div className="actions">
                <Button as={Link} to={`/lost-found/${item.id}`} variant="tertiary">View</Button>
                {item.status === 'Open' && !item.isRemoved && (
                  <Button variant="secondary" disabled={busy} onClick={() => resolve(item)}>Resolve</Button>
                )}
                <Button variant="tertiary" onClick={() => setConfirm(item)}>Delete</Button>
              </div>
            </div>
          </Card>
        ))}
        <Pagination page={data.page} pages={data.pages} onChange={setPage} />
      </div>
      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm ? `Delete ${confirm.itemName}?` : undefined}
        footer={(
          <>
            <Button variant="tertiary" onClick={() => setConfirm(null)}>Cancel</Button>
            <Button variant="primary" disabled={busy} onClick={remove}>Delete listing</Button>
          </>
        )}
      >
        <p className="muted">This removes the listing and its photo for good. It cannot be undone.</p>
      </Modal>
    </>
  );
}
