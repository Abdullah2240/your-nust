import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api.js';
import { ErrorState, Spinner } from '../../components/ui.jsx';

// Each tile links to the tab that handles it. Work that waits for an admin comes first.
const WAITING = [
  { key: 'pendingProjects', label: 'Projects to approve', to: 'project-approvals' },
  { key: 'openReports', label: 'Reports to review', to: 'reports' },
  { key: 'pendingRides', label: 'Recurring rides to approve', to: 'ride-approvals' },
];
const TOTALS = [
  { key: 'lostOpen', label: 'Open Lost & Found listings', to: null, href: '/lost-found' },
  { key: 'menuItems', label: 'Dishes on the menus', to: 'cafeterias' },
  { key: 'users', label: 'Members', to: 'users' },
  { key: 'verifiedUsers', label: 'Verified members', to: 'users' },
];

export default function DashboardTab({ availablePaths = [] }) {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setError(null);
    api.get('/admin/stats').then(setStats).catch(setError);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!stats) return <Spinner />;

  const tile = (t) => {
    const missing = stats.unavailable?.includes(t.key);
    const count = stats[t.key] ?? 0;
    const body = <><span className="mono">{missing ? '–' : count}</span><span>{t.label}</span></>;
    const target = t.to && availablePaths.includes(t.to) ? `/admin/${t.to}` : t.href;
    const className = `stat${!missing && count > 0 && WAITING.includes(t) ? ' due' : ''}`;
    return target ? <Link key={t.key} to={target} className={`${className} stat-link`}>{body}</Link> : <div key={t.key} className={className}>{body}</div>;
  };

  return (
    <div>
      <h2>Waiting for you</h2>
      <div className="stat-grid waiting">{WAITING.map(tile)}</div>
      <h2>On the site</h2>
      <div className="stat-grid totals">{TOTALS.map(tile)}</div>
    </div>
  );
}
