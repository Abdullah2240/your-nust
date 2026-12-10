import { useState } from 'react';
import { api } from '../../lib/api.js';
import { CAFETERIAS, FOOD_CATEGORIES } from '../../lib/constants.js';
import { Button, Field, Input, Select } from '../../components/ui.jsx';

// Add or edit one menu item. `item` null means add. Server `fields` errors land under the inputs.
export default function MenuItemForm({ item, cafeteria, onCancel, onSaved }) {
  const [form, setForm] = useState({
    cafeteria: item?.cafeteria || cafeteria,
    name: item?.name || '',
    category: item?.category || FOOD_CATEGORIES[0],
    price: item && item.price != null ? String(item.price) : '',
    marketRate: !!item?.marketRate,
  });
  const [fields, setFields] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFields({});
    setMessage(null);
    try {
      const body = { ...form, price: form.marketRate || form.price === '' ? null : Number(form.price) };
      const saved = item ? await api.patch(`/cafeterias/items/${item.id}`, body) : await api.post('/cafeterias/items', body);
      onSaved(saved);
    } catch (err) {
      setFields(err.fields || {});
      // A 409 duplicate carries fields.name, so only show the banner when nothing is field-specific.
      if (!Object.keys(err.fields || {}).length) setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      {message && <p className="field-error" role="alert">{message}</p>}
      <Field label="Dish name" error={fields.name}>
        {(id) => (
          <Input id={id} value={form.name} onChange={set('name')} placeholder="Chicken Biryani" invalid={!!fields.name} autoFocus />
        )}
      </Field>
      <Field label="Cafeteria" error={fields.cafeteria}>
        {(id) => <Select id={id} value={form.cafeteria} onChange={set('cafeteria')} options={CAFETERIAS} invalid={!!fields.cafeteria} />}
      </Field>
      <Field label="Category" error={fields.category}>
        {(id) => <Select id={id} value={form.category} onChange={set('category')} options={FOOD_CATEGORIES} invalid={!!fields.category} />}
      </Field>
      <Field label="Price in rupees" error={fields.price} hint="Whole rupees, for example 250">
        {(id) => (
          <Input id={id} type="number" min="1" step="1" value={form.marketRate ? '' : form.price} onChange={set('price')} placeholder={form.marketRate ? 'Market rate' : '250'} invalid={!!fields.price} disabled={form.marketRate} />
        )}
      </Field>
      <div className="radio-list">
        <label>
          <input type="checkbox" checked={form.marketRate} onChange={(e) => setForm((f) => ({ ...f, marketRate: e.target.checked }))} />
          Sold at market rate (no fixed price)
        </label>
      </div>
      <div className="actions">
        <Button variant="tertiary" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button variant="primary" type="submit" disabled={busy}>{item ? 'Save changes' : 'Add item'}</Button>
      </div>
    </form>
  );
}
