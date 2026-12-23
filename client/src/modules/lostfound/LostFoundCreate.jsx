import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../../lib/api.js';
import { LOST_CATEGORIES } from '../../lib/constants.js';
import { blockEnterSubmit } from '../../lib/enterKey.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import ImagePicker from '../../components/ImagePicker.jsx';
import { useToast } from '../../components/Toast.jsx';
import { Button, Card, Field, Input, PageHead, Segmented, Select, Textarea } from '../../components/ui.jsx';
import './lostfound.css';

// Today in Pakistan (UTC+5, no DST), the same day the server checks against, whatever time zone
// or clock the phone is set to.
const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000;
const today = () => new Date(Date.now() + PAKISTAN_OFFSET_MS).toISOString().slice(0, 10);

export default function LostFoundCreate() {
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const hasPhone = !!user?.phone;

  const [form, setForm] = useState({
    type: 'Lost',
    itemName: '',
    description: '',
    location: '',
    date: today(),
    category: LOST_CATEGORIES[0],
    contactMethod: 'email',
  });
  const [image, setImage] = useState(null);
  const [fields, setFields] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  // The same checks the server makes, so an obvious slip never costs a round trip.
  const localErrors = () => {
    const errors = {};
    if (form.itemName.trim().length < 2) errors.itemName = 'Name the item';
    if (form.location.trim().length < 2) errors.location = 'Where was it? Add a place on campus';
    if (!form.date) errors.date = 'Pick the date it was lost or found';
    else if (form.date > today()) errors.date = 'The date cannot be in the future';
    return errors;
  };

  const submit = async (e) => {
    e.preventDefault();
    setMessage(null);
    const found = localErrors();
    setFields(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      const data = new FormData();
      Object.entries(form).forEach(([key, value]) => data.append(key, value));
      if (image) data.append('image', image);
      const item = await api.upload('/lost-found', data);
      toast('Listing posted');
      navigate(`/lost-found/${item.id}`);
    } catch (err) {
      setFields(err.fields || {});
      if (!Object.keys(err.fields || {}).length) setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHead place="court" low
        title="Post a listing"
        subtitle="Verified members only. Your listing goes live as soon as you post it."
      />
      <div className="wrap body">
        <Card as="form" className="form-card" onSubmit={submit} onKeyDown={blockEnterSubmit} noValidate>
          {message && <p className="form-error" role="alert">{message}</p>}
          <div className="field">
            <span className="field-caption">What happened?</span>
            <Segmented
              label="What happened?"
              options={[{ value: 'Lost', label: 'I lost something' }, { value: 'Found', label: 'I found something' }]}
              value={form.type}
              onChange={(v) => setForm((f) => ({ ...f, type: v }))}
            />
          </div>
          <Field label="Item" error={fields.itemName}>
            {(id) => (
              <Input id={id} voice value={form.itemName} onChange={set('itemName')} placeholder="Black Casio calculator" invalid={!!fields.itemName} maxLength={80} />
            )}
          </Field>
          <Field label="Description" error={fields.description}>
            {(id) => (
              <Textarea id={id} rows={3} maxLength={1000} value={form.description} onChange={set('description')} invalid={!!fields.description} placeholder="Colour, brand, marks, where you last had it" />
            )}
          </Field>
          <div className="grid2">
            <Field label="Where" error={fields.location}>
              {(id) => <Input id={id} voice value={form.location} onChange={set('location')} placeholder="SEECS library" invalid={!!fields.location} maxLength={120} />}
            </Field>
            <Field label="When" error={fields.date}>
              {(id) => <Input id={id} type="date" max={today()} value={form.date} onChange={set('date')} invalid={!!fields.date} />}
            </Field>
          </div>
          <Field label="Category" error={fields.category}>
            {(id) => <Select id={id} value={form.category} onChange={set('category')} options={LOST_CATEGORIES} invalid={!!fields.category} />}
          </Field>
          <Field label="Photo, optional" error={fields.image}>
            {(id) => <ImagePicker id={id} value={image} onChange={setImage} />}
          </Field>
          <Field
            label="When you accept a claim, share my"
            error={fields.contactMethod}
            hint={hasPhone
              ? 'Your phone number is never shown publicly.'
              : <>Add a phone number in your profile to use this.<br />Your phone number is never shown publicly.</>}
          >
            {(id) => (
              <Select
                id={id}
                value={form.contactMethod}
                onChange={set('contactMethod')}
                invalid={!!fields.contactMethod}
                options={[
                  { value: 'email', label: 'NUST email' },
                  { value: 'phone', label: 'Phone number', disabled: !hasPhone },
                ]}
              />
            )}
          </Field>
          <div className="actions">
            <Button as={Link} to="/lost-found" variant="tertiary">Cancel</Button>
            <Button variant="primary" type="submit" disabled={busy}>{busy ? 'Posting…' : 'Post listing'}</Button>
          </div>
        </Card>
      </div>
    </>
  );
}
