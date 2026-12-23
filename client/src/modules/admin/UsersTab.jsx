import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext.jsx';
import { api } from '../../lib/api.js';
import { formatDate } from '../../lib/format.js';
import { Button, EmptyState, ErrorState, Input, Select, Spinner, StatusDot } from '../../components/ui.jsx';
import Modal from '../../components/Modal.jsx';
import Pagination from '../../components/Pagination.jsx';
import { useToast } from '../../components/Toast.jsx';

const ROLES = [{ value: 'member', label: 'Member' }, { value: 'reviewer', label: 'Reviewer' }, { value: 'admin', label: 'Admin' }];
const ROLE_TEXT = {
  member: 'They keep their account and posts, but lose access to the admin panel.',
  reviewer: 'Reviewers can approve projects and handle reported posts. They cannot edit menus, approve rides or manage users.',
  admin: 'Admins can edit cafeteria menus, approve posts, remove reported content and manage users.',
};
const ROLE_NAME = { member: 'a member', reviewer: 'a reviewer', admin: 'an admin' };

export default function UsersTab() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => { setQuery(q); setPage(1); }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(() => {
    setError(null);
    api.get('/admin/users', { q: query, page }).then(setData).catch(setError);
  }, [query, page]);

  useEffect(() => {
    load();
  }, [load]);

  const changeRole = async () => {
    setBusy(true);
    try {
      await api.patch(`/admin/users/${confirm.user.id}/role`, { role: confirm.role });
      toast(`${confirm.user.name} is now ${ROLE_NAME[confirm.role]}.`);
      setConfirm(null);
      load();
    } catch (err) {
      toast(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="row between" style={{ marginBottom: 20 }}>
        <h2>Users and roles</h2>
        <Input style={{ maxWidth: 280 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" aria-label="Search users" />
      </div>
      {error && <ErrorState error={error} onRetry={load} />}
      {!error && !data && <Spinner />}
      {data && data.items.length === 0 && <EmptyState title="No users match that search." />}
      {data && data.items.length > 0 && (
        <>
          <div className="table-scroll">
            <table className="table">
              <thead><tr><th>Name</th><th>Email</th><th>School</th><th>Joined</th><th>Role</th></tr></thead>
              <tbody>
                {data.items.map((u) => (
                  <tr key={u.id}>
                    <td>
                      {u.name}
                      {!u.isVerified && <div><StatusDot status="pending" label="Not verified" /></div>}
                    </td>
                    <td className="muted">{u.email}</td>
                    <td className="mono">{u.department}</td>
                    <td className="mono">{formatDate(u.createdAt)}</td>
                    <td>
                      {u.id === me.id ? (
                        <span className="meta">Admin (you)</span>
                      ) : (
                        <Select aria-label={`Role for ${u.name}`} value={u.role} options={ROLES} onChange={(e) => setConfirm({ user: u, role: e.target.value })} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </>
      )}
      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={`Make ${confirm?.user.name} ${ROLE_NAME[confirm?.role]}?`}
        footer={
          <>
            <Button variant="tertiary" onClick={() => setConfirm(null)}>Cancel</Button>
            <Button variant="primary" disabled={busy} onClick={changeRole}>Change role</Button>
          </>
        }
      >
        <p className="muted">
          {ROLE_TEXT[confirm?.role]}
        </p>
      </Modal>
    </div>
  );
}
