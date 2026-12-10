import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api.js';
import { CAFETERIAS } from '../../lib/constants.js';
import { formatItemPrice } from '../../lib/format.js';
import { Button, EmptyState, ErrorState, Segmented, Spinner, StatusDot } from '../../components/ui.jsx';
import Modal from '../../components/Modal.jsx';
import { useToast } from '../../components/Toast.jsx';
import MenuItemForm from './MenuItemForm.jsx';
import './cafeterias.css';

// Admin tab: one cafeteria at a time, hidden items included (FR-14, FR-33).
export default function CafeteriaAdmin() {
  const toast = useToast();
  const [cafeteria, setCafeteria] = useState(CAFETERIAS[0]);
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // { item } with item null while adding
  const [confirm, setConfirm] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [busy, setBusy] = useState(false);

  // Clicking C1 then C2 quickly can land the C1 response last, so only the newest
  // request is allowed to write to the table (review on PR #6).
  const latest = useRef(0);
  const load = useCallback(() => {
    const request = latest.current + 1;
    latest.current = request;
    setError(null);
    setItems(null);
    api.get('/cafeterias/items', { cafeteria, includeUnavailable: 'true', sort: 'name' })
      .then((rows) => request === latest.current && setItems(rows))
      .catch((err) => request === latest.current && setError(err));
  }, [cafeteria]);

  useEffect(() => {
    load();
  }, [load]);

  const saved = (item) => {
    const added = !editing?.item;
    setEditing(null);
    toast(added ? `${item.name} added to ${item.cafeteria}.` : `${item.name} saved.`);
    // Moving an item to another cafeteria follows it there, so the admin still sees the row.
    if (item.cafeteria !== cafeteria) setCafeteria(item.cafeteria);
    else load();
  };

  const toggle = async (item) => {
    setBusyId(item.id);
    const request = latest.current;
    try {
      const next = await api.patch(`/cafeterias/items/${item.id}`, { isAvailable: !item.isAvailable });
      // The admin may have switched cafeteria while this was saving; that table is not ours to change.
      if (request === latest.current) setItems((list) => list?.map((i) => (i.id === next.id ? next : i)) ?? list);
      toast(next.isAvailable ? `${next.name} is back on the public menu.` : `${next.name} is hidden from the public menu.`);
    } catch (err) {
      toast(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.del(`/cafeterias/items/${confirm.id}`);
      toast(`${confirm.name} deleted from ${confirm.cafeteria}.`);
      setConfirm(null);
      load();
    } catch (err) {
      toast(err.message);
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h2 style={{ marginBottom: 8 }}>Cafeteria menus</h2>
      <p className="muted" style={{ marginBottom: 20 }}>
        Add, edit and price the dishes students see on the Cafeterias page. Hidden dishes stay here but drop off the public menu.
      </p>
      <div className="menu-admin-bar">
        <Segmented
          label="Cafeteria"
          options={CAFETERIAS.map((c) => ({ value: c, label: c }))}
          value={cafeteria}
          onChange={setCafeteria}
        />
        <Button variant="primary" onClick={() => setEditing({ item: null })}>Add item</Button>
      </div>
      {error && <ErrorState error={error} onRetry={load} />}
      {!error && !items && <Spinner label="Loading the menu" />}
      {items && items.length === 0 && (
        <EmptyState title={`${cafeteria} has no dishes yet.`}>Use Add item to put the first dish on the menu.</EmptyState>
      )}
      {items && items.length > 0 && (
        <table className="table menu-admin-table">
          <thead>
            <tr><th>Name</th><th>Category</th><th>Price</th><th>Available</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className={item.isAvailable ? undefined : 'row-hidden'}>
                <td data-label="Name">{item.name}</td>
                <td data-label="Category">{item.category}</td>
                <td data-label="Price" className="mono">{formatItemPrice(item)}</td>
                <td data-label="Available">
                  <button
                    type="button"
                    className="avail-toggle"
                    aria-pressed={item.isAvailable}
                    disabled={busyId === item.id}
                    onClick={() => toggle(item)}
                  >
                    <StatusDot status={item.isAvailable ? 'Active' : 'Resolved'} label={item.isAvailable ? 'Available' : 'Hidden'} />
                  </button>
                </td>
                <td data-label="Actions" className="row-actions">
                  <Button variant="tertiary" onClick={() => setEditing({ item })}>Edit</Button>
                  <Button variant="tertiary" onClick={() => setConfirm(item)}>Delete</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.item ? `Edit ${editing.item.name}` : `Add an item to ${cafeteria}`}
      >
        {editing && (
          <MenuItemForm
            item={editing.item}
            cafeteria={cafeteria}
            onCancel={() => setEditing(null)}
            onSaved={saved}
          />
        )}
      </Modal>
      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm ? `Delete ${confirm.name} from ${confirm.cafeteria}?` : undefined}
        footer={
          <>
            <Button variant="tertiary" onClick={() => setConfirm(null)}>Cancel</Button>
            <Button variant="primary" disabled={busy} onClick={remove}>Delete item</Button>
          </>
        }
      >
        <p className="muted">
          This removes the dish from the menu for good. To take it off the public page for a while, use the Available toggle instead.
        </p>
      </Modal>
    </div>
  );
}
