import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../../lib/api.js';
import { formatDate } from '../../lib/format.js';
import { useAuthGate } from '../../auth/useAuthGate.js';
import { PlacePage } from '../../components/campus/Campus.jsx';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import ReportButton from '../../components/ReportButton.jsx';
import { useToast } from '../../components/Toast.jsx';
import { Button, Chip, EmptyState, ErrorState, Field, Spinner, StatusDot, Textarea } from '../../components/ui.jsx';
import { useApi } from '../requests/useApi.js';
import { CATEGORY_ICON } from './LostItemCard.jsx';
import './lostfound.css';

// Keyed by id so going from one listing to another remounts the page instead of
// showing the previous listing while the next one loads (review on PR #6).
export default function LostFoundDetailRoute() {
  const { id } = useParams();
  return <LostFoundDetail key={id} id={id} />;
}

function LostFoundDetail({ id }) {
  const navigate = useNavigate();
  const toast = useToast();
  const gate = useAuthGate();
  const { data: item, error, loading, reload } = useApi(() => api.get(`/lost-found/${id}`), [id]);
  const [confirm, setConfirm] = useState(null); // 'resolve' | 'delete'
  const [busy, setBusy] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const [claim, setClaim] = useState('');
  const [claimError, setClaimError] = useState(null);

  const resolve = async () => {
    setBusy(true);
    try {
      await api.patch(`/lost-found/${id}/resolve`);
      setConfirm(null);
      toast('Marked as resolved');
      reload();
    } catch (err) {
      toast(err.message);
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.del(`/lost-found/${id}`);
      toast('Listing deleted');
      navigate('/lost-found');
    } catch (err) {
      toast(err.message);
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  // FR-12: the claim goes through Anosh's interest requests, so the poster decides
  // whether their contact details are shared.
  const sendClaim = async (e) => {
    e.preventDefault();
    setBusy(true);
    setClaimError(null);
    try {
      await api.post('/requests', { targetType: 'lostfound', targetId: id, message: claim });
      setClaimOpen(false);
      setClaim('');
      toast("Sent. You'll get a notification when they reply.");
    } catch (err) {
      setClaimError(err);
    } finally {
      setBusy(false);
    }
  };

  const openClaim = () => gate('contact the poster', () => {
    setClaim('');
    setClaimError(null);
    setClaimOpen(true);
  });

  const backLink = (
    <Link className="textlink" to="/lost-found"><Icon name="back" />Back to Lost &amp; Found</Link>
  );

  if (loading && !item) {
    return <PlacePage place="court">{backLink}<Spinner label="Loading the listing" /></PlacePage>;
  }
  if (error) {
    return (
      <PlacePage place="court">
        {backLink}
        {error.status === 404
          ? <EmptyState title="This listing was removed or doesn't exist.">Try the Lost &amp; Found list for something similar.</EmptyState>
          : <ErrorState error={error} onRetry={reload} />}
      </PlacePage>
    );
  }

  return (
    <PlacePage place="court">
      {backLink}
      <div className="detail">
        <div className="thumb">
          {item.imageUrl
            ? <img src={item.imageUrl} alt={item.itemName} />
            : <span className={`map-pin ${item.type === 'Found' ? 'found' : ''}`}><Icon name={CATEGORY_ICON[item.category] || 'lost'} /></span>}
        </div>
        <div>
          {item.isRemoved && (
            <p className="notice" role="status">A moderator removed this listing, so only you and the admins can see it.</p>
          )}
          <div className="row">
            <Chip>{item.type}</Chip>
            <StatusDot status={item.status} />
          </div>
          <h1 style={{ marginTop: 14 }}>{item.itemName}</h1>
          <dl className="kv">
            <dt>Where</dt>
            <dd>{item.location}</dd>
            <dt>When</dt>
            <dd>{formatDate(item.date)}</dd>
            <dt>Category</dt>
            <dd>{item.category}</dd>
            <dt>Posted by</dt>
            <dd>{item.owner?.name}{item.owner?.department ? `, ${item.owner.department}` : ''}</dd>
          </dl>
          <p>{item.description || 'No description added.'}</p>
          <div className="panel">
            <strong>Contact</strong><br />
            <span className="muted">Contact details are shared only after the poster accepts your claim.</span>
          </div>
          {item.isMine ? (
            <div className="actions">
              {item.status === 'Open' && (
                <Button variant="secondary" onClick={() => setConfirm('resolve')}>Mark as resolved</Button>
              )}
              <Button variant="tertiary" onClick={() => setConfirm('delete')}>Delete</Button>
            </div>
          ) : (
            <div className="actions">
              {item.status === 'Resolved'
                ? <p className="muted">This item has been returned.</p>
                : (
                  <Button variant="primary" onClick={openClaim}>
                    {item.type === 'Found' ? 'This is mine' : 'I found this'}
                  </Button>
                )}
            </div>
          )}
          <p style={{ marginTop: 20 }}><ReportButton targetType="lostfound" targetId={item.id} /></p>
        </div>
      </div>
      <Modal
        open={confirm === 'resolve'}
        onClose={() => setConfirm(null)}
        title="Mark this as resolved?"
        footer={(
          <>
            <Button variant="tertiary" onClick={() => setConfirm(null)}>Cancel</Button>
            <Button variant="primary" disabled={busy} onClick={resolve}>Mark as resolved</Button>
          </>
        )}
      >
        <p className="muted">
          It stays on the site with a Resolved label, and nobody can claim it any more.
        </p>
      </Modal>
      <Modal
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        title={`Delete ${item?.itemName}?`}
        footer={(
          <>
            <Button variant="tertiary" onClick={() => setConfirm(null)}>Cancel</Button>
            <Button variant="primary" disabled={busy} onClick={remove}>Delete listing</Button>
          </>
        )}
      >
        <p className="muted">This removes the listing and its photo for good. It cannot be undone.</p>
      </Modal>
      <Modal
        open={claimOpen}
        onClose={() => setClaimOpen(false)}
        title={item?.type === 'Found' ? 'Claim this item' : 'Tell the owner'}
      >
        <form onSubmit={sendClaim} noValidate>
          <p className="muted">
            The poster gets your name and school. Add a detail only the real owner would know.
          </p>
          <div style={{ marginTop: 14 }}>
            <Field label="Your message" error={claimError?.fields?.message} hint="Between 10 and 500 characters.">
              {(fieldId) => (
                <Textarea
                  id={fieldId}
                  rows={3}
                  maxLength={500}
                  invalid={!!claimError?.fields?.message}
                  value={claim}
                  onChange={(e) => setClaim(e.target.value)}
                  placeholder="It has my initials on the back"
                />
              )}
            </Field>
          </div>
          {claimError && !claimError.fields?.message && (
            <p className="form-error" role="alert">{claimError.message}</p>
          )}
          <div className="actions">
            <Button variant="tertiary" onClick={() => setClaimOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" disabled={busy || claim.trim().length < 10}>
              {busy ? 'Sending…' : 'Send'}
            </Button>
          </div>
        </form>
      </Modal>
    </PlacePage>
  );
}
