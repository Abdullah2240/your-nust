import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../../lib/api.js';
import { formatDate } from '../../lib/format.js';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import ReportButton from '../../components/ReportButton.jsx';
import { useToast } from '../../components/Toast.jsx';
import { Button, Chip, EmptyState, ErrorState, Spinner, StatusDot } from '../../components/ui.jsx';
import { useApi } from '../requests/useApi.js';
import { CATEGORY_ICON } from './LostItemCard.jsx';
import './lostfound.css';

export default function LostFoundDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: item, error, loading, reload } = useApi(() => api.get(`/lost-found/${id}`), [id]);
  const [confirm, setConfirm] = useState(null); // 'resolve' | 'delete'
  const [busy, setBusy] = useState(false);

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

  const backLink = (
    <Link className="textlink" to="/lost-found"><Icon name="back" />Back to Lost &amp; Found</Link>
  );

  if (loading && !item) {
    return <div className="wrap body">{backLink}<Spinner label="Loading the listing" /></div>;
  }
  if (error) {
    return (
      <div className="wrap body">
        {backLink}
        {error.status === 404
          ? <EmptyState title="This listing was removed or doesn't exist.">Try the Lost &amp; Found list for something similar.</EmptyState>
          : <ErrorState error={error} onRetry={reload} />}
      </div>
    );
  }

  return (
    <div className="wrap body">
      {backLink}
      <div className="detail">
        <div className="thumb">
          {item.imageUrl
            ? <img src={item.imageUrl} alt={item.itemName} />
            : <Icon name={CATEGORY_ICON[item.category] || 'lost'} />}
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
          {item.isMine && (
            <div className="actions">
              {item.status === 'Open' && (
                <Button variant="secondary" onClick={() => setConfirm('resolve')}>Mark as resolved</Button>
              )}
              <Button variant="tertiary" onClick={() => setConfirm('delete')}>Delete</Button>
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
    </div>
  );
}
